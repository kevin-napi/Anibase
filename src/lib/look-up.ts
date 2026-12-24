import type { AnimeSummary, MediaDetail } from "./types";

/** What Shasho needs to tell someone about an anime or manga. */
export type LookedUp = AnimeSummary &
  Pick<MediaDetail, "startDate"> & { synonyms: string[] };

/** "Kaiju No. 8" and "kaiju no 8" are the same, "BLAME!" and "Blame" too. */
const key = (title: string) =>
  title
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, "");

/**
 * What someone most likely means, out of results with the most popular first.
 * The most popular one isn't always it: "Another" also finds everything set in
 * another world.
 */
export function bestMatch<T extends Pick<LookedUp, "title" | "synonyms">>(
  q: string,
  results: T[],
): T | undefined {
  const wanted = key(q);
  return (
    results.find(
      ({ title, synonyms }) =>
        wanted !== "" &&
        [title.english, title.romaji, ...synonyms].some(
          (name) => name && key(name) === wanted,
        ),
    ) ?? results[0]
  );
}
