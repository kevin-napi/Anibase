import type { AnimeSummary, MediaDetail } from "./types";

/** What Shasho needs to tell someone about an anime or manga. */
export type LookedUp = AnimeSummary &
  Pick<MediaDetail, "startDate"> & { synonyms: string[] };

const exactly = (title: string) => title.normalize("NFKC").toLowerCase();

/** "Kaiju No. 8" and "kaiju no 8" are the same, "Pokémon" and "pokemon" too. */
const loosely = (title: string) =>
  title
    .normalize("NFKD")
    // Accents, but not the marks that make another letter in other scripts.
    .replace(/[\u0300-\u036f]/g, "")
    .normalize("NFC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\p{M}]/gu, "");

/**
 * What someone most likely means, out of results with the most popular first.
 * The most popular one isn't always it: "Another" also finds everything set in
 * another world. Titles go before other names.
 */
export function bestMatch<T extends Pick<LookedUp, "title" | "synonyms">>(
  q: string,
  results: T[],
): T | undefined {
  const find = (read: (name: string) => string, names: (it: T) => unknown[]) =>
    results.find((it) =>
      names(it).some(
        (name) =>
          typeof name === "string" && read(q) !== "" && read(name) === read(q),
      ),
    );
  const titles = ({ title }: T) => [title.english, title.romaji];
  return (
    // Someone who types "K-ON!!" means the second season, but "blame" is just
    // a quick way to type the popular "BLAME!".
    (/[^\p{L}\p{N}\p{M}\s]/u.test(q) ? find(exactly, titles) : undefined) ??
    find(loosely, titles) ??
    find(loosely, ({ synonyms }) => synonyms) ??
    results[0]
  );
}
