export type Option = {
  value: string;
  label: string;
  /** Another name to find it by. */
  alias?: string;
};

export type OptionGroup = { name?: string; options: Option[] };

const plain = (text: string) =>
  text
    .normalize("NFKD")
    // Accents, but not the marks that make another letter in other scripts.
    // The last one is what's left of some emoji.
    .replace(/[\u0300-\u036f\ufe0f]/g, "")
    .normalize("NFC")
    .toLowerCase()
    .replace(/['’]/g, "") // "dont" finds "Don't".
    .replace(/[^\p{L}\p{N}\p{M}]+/gu, " ")
    .trim();

const squash = (text: string) => text.replaceAll(" ", "");

/** Lower is better, and null is no match. "scifi" also finds "Sci-Fi". */
function rank(name: string, typed: string): number | null {
  const text = plain(name);
  if (squash(text) === squash(typed)) return 0;
  if (squash(text).startsWith(squash(typed))) return 1;
  if (` ${text}`.includes(` ${typed}`)) return 2;
  return squash(text).includes(squash(typed)) ? 3 : null;
}

/** Scripts that don't put spaces between words, or where a letter says a lot. */
const DENSE =
  /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{Script=Thai}]/u;

/**
 * Tells how well what someone typed fits a title's names. 0 is a whole name, 1
 * the start of a word, 2 any other part that's long enough to mean something,
 * and null no match. The words can be in any order.
 */
export function titleRanker(typed: string): (names: string[]) => number | null {
  const words = plain(typed).split(" ").filter(Boolean);
  if (words.length === 0) return () => null;
  const joined = words.join("");
  // Three letters are in the middle of too much: "air" is in "Fairy Tail".
  const isTelling = words.map((word) => word.length >= 4 || DENSE.test(word));
  const rankName = (name: string) => {
    const text = plain(name);
    if (squash(text) === joined) return 0;
    // "rezero" finds "Re:ZERO".
    if (squash(text).startsWith(joined)) return 1;
    if (words.every((word) => ` ${text}`.includes(` ${word}`))) return 1;
    const isPart = words.every(
      (word, i) =>
        ` ${text}`.includes(` ${word}`) ||
        (isTelling[i] && text.includes(word)),
    );
    return isPart ? 2 : null;
  };
  return (names) => {
    const ranks = names.map(rankName).filter((it) => it !== null);
    return ranks.length > 0 ? Math.min(...ranks) : null;
  };
}

/** The options that fit what someone typed, best first. */
export function matchOptions<T extends Option>(
  options: T[],
  text: string,
): T[] {
  const typed = plain(text);
  if (!typed) return text.trim() ? [] : options;
  return options
    .flatMap((option) => {
      const ranks = [option.label, option.alias ?? ""]
        .map((name) => rank(name, typed))
        .filter((it) => it !== null);
      return ranks.length > 0 ? [{ option, rank: Math.min(...ranks) }] : [];
    })
    .sort((a, b) => a.rank - b.rank)
    .map(({ option }) => option);
}
