/** A part ends after about one in this many ids, or when it's full. */
const CUT_ONE_IN = 100;

const endsPart = (id: number) =>
  (Math.imul(id, 2_654_435_761) >>> 0) % CUT_ONE_IN === 0;

/**
 * Cuts ids into parts to ask for and keep. The ids themselves say where, not
 * their place in the list, so adding or removing one leaves most parts as they
 * were.
 */
export function toParts(ids: number[], size: number): number[][] {
  const parts: number[][] = [];
  let part: number[] = [];
  for (const id of ids.toSorted((a, b) => a - b)) {
    part.push(id);
    if (part.length === size || endsPart(id)) {
      parts.push(part);
      part = [];
    }
  }
  return part.length > 0 ? [...parts, part] : parts;
}

/**
 * Loads things a few at a time, and stops when one fails. It waits for those that
 * were on their way with it, as they might not be kept otherwise.
 */
export async function loadAll<T, R>(
  items: T[],
  load: (item: T) => Promise<R>,
  atOnce: number,
): Promise<R[]> {
  const loaded: R[] = [];
  for (let i = 0; i < items.length; i += atOnce) {
    const results = await Promise.allSettled(
      items.slice(i, i + atOnce).map(load),
    );
    for (const result of results) {
      if (result.status === "rejected") throw result.reason;
      loaded.push(result.value);
    }
  }
  return loaded;
}
