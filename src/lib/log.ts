/**
 * Keeps what people were saving, and their sign-in codes, out of the logs:
 * Drizzle puts the values of a query in the errors it throws.
 */

/** Fields that say what went wrong, and never what someone typed. */
const KEPT = ["code", "digest", "status", "table", "constraint"] as const;

/** Anyone can get a long text into the logs. More than this helps nobody. */
const MAX_TEXT = 10_000;

/** Quick for any text: a slow search here would hold up the whole server. */
function withoutParams(long: string) {
  let text = long.slice(0, MAX_TEXT);
  const query = text.indexOf("Failed query: ");
  const params = query < 0 ? -1 : text.indexOf("\nparams: ", query);
  if (params >= 0) text = text.slice(0, params);
  // Postgres repeats a value that it can't read.
  return text.replace(/(invalid input [^:"]{0,80}: )"[\s\S]*/, "$1…");
}

const isPlain = (value: object) =>
  [Object.prototype, null].includes(Object.getPrototypeOf(value));

/** Deeper than what the console shows. */
const MAX_DEPTH = 4;

/** A copy of what's about to be logged, without any values from a query. */
export function withoutValues(value: unknown, depth = 0): unknown {
  if (typeof value === "string") return withoutParams(value);
  if (Array.isArray(value) && depth < MAX_DEPTH) {
    return value.map((item) => withoutValues(item, depth + 1));
  }
  if (!(value instanceof Error)) {
    if (!value || typeof value !== "object" || depth >= MAX_DEPTH) return value;
    if (!isPlain(value)) return value;
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [
        key,
        withoutValues(item, depth + 1),
      ]),
    );
  }
  const { message, name, stack = "", cause } = value;
  const isQuery = "query" in value && "params" in value;
  const copy = new Error(
    withoutParams(isQuery ? `Failed query: ${value.query}` : message),
  );
  copy.name = name;
  // The stack starts with the message, however many lines that has.
  const at = message ? stack.indexOf(message) : -1;
  const frames =
    at >= 0
      ? stack.slice(at + message.length)
      : stack.slice(Math.max(0, stack.search(/\n {4}at /)));
  copy.stack = `${name}: ${copy.message}${frames.slice(0, MAX_TEXT)}`;
  for (const key of KEPT) {
    const kept = (value as Error & { [K in typeof key]?: unknown })[key];
    if (kept !== undefined) Object.assign(copy, { [key]: kept });
  }
  if (depth < MAX_DEPTH) {
    if (cause !== undefined) copy.cause = withoutValues(cause, depth + 1);
    if (value instanceof AggregateError) {
      Object.assign(copy, { errors: withoutValues(value.errors, depth + 1) });
    }
  }
  return copy;
}

/** From now on, for everything on this server, also Next.js and Better Auth. */
export function hideValuesInLogs() {
  for (const level of ["error", "warn", "log"] as const) {
    const write = console[level].bind(console);
    console[level] = (...values: unknown[]) =>
      write(
        ...values.map((value) => {
          try {
            return withoutValues(value);
          } catch {
            return "Something that couldn't be logged safely";
          }
        }),
      );
  }
}
