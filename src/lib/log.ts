/**
 * Keeps what people were saving, and their sign-in codes, out of the logs:
 * Drizzle puts the values of a query in the errors it throws.
 */

/** Fields that say what went wrong, and never what someone typed. */
const KEPT = ["code", "digest", "status", "table", "constraint"] as const;

const withoutParams = (text: string) =>
  text.replace(/(Failed query: [\s\S]*?)\nparams: [\s\S]*/, "$1");

/** A copy of what's about to be logged, without any values from a query. */
export function withoutValues(value: unknown, depth = 0): unknown {
  if (typeof value === "string") return withoutParams(value);
  if (!(value instanceof Error)) return value;
  const { message, name, stack = "", cause } = value;
  const isQuery = "query" in value && "params" in value;
  const copy = new Error(
    isQuery ? `Failed query: ${value.query}` : withoutParams(message),
  );
  copy.name = name;
  // The stack starts with the message, however many lines that has.
  const at = message ? stack.indexOf(message) : -1;
  const frames =
    at >= 0
      ? stack.slice(at + message.length)
      : stack.slice(Math.max(0, stack.search(/\n\s+at /)));
  copy.stack = `${name}: ${copy.message}${frames}`;
  for (const key of KEPT) {
    const kept = (value as Error & { [K in typeof key]?: unknown })[key];
    if (kept !== undefined) Object.assign(copy, { [key]: kept });
  }
  if (cause !== undefined && depth < 5) {
    copy.cause = withoutValues(cause, depth + 1);
  }
  return copy;
}

/** From now on, for everything on this server, also Next.js and Better Auth. */
export function hideValuesInLogs() {
  for (const level of ["error", "warn", "log"] as const) {
    const write = console[level].bind(console);
    console[level] = (...values: unknown[]) =>
      write(...values.map((value) => withoutValues(value)));
  }
}
