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
