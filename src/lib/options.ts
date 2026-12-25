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
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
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

/**
 * Whether what someone typed is part of a title: the start of a word, or any
 * part if it's long enough to mean something. The words can be in any order.
 */
export function fitsTitle(title: string, typed: string): boolean {
  const text = plain(title);
  const words = plain(typed).split(" ");
  if (words[0] === "") return false;
  // "rezero" finds "Re:ZERO".
  if (squash(text).startsWith(words.join(""))) return true;
  return words.every(
    (word) =>
      ` ${text}`.includes(` ${word}`) ||
      // One Japanese character can be a whole word.
      ((word.length >= 3 || /[^\x00-\x7f]/.test(word)) && text.includes(word)),
  );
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
