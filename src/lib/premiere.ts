export type FuzzyDate = {
  year: number | null;
  month: number | null;
  day: number | null;
};

type Unreleased = {
  format: string | null;
  nextAiringEpisode: { airingAt: number; episode: number } | null;
};

/**
 * When the first episode airs, in Unix seconds, if that's known. The start date
 * is the day in Japan, which is often another one elsewhere. Films and OVAs come
 * out on a day, for which AniList has midnight.
 */
export const premieresAt = ({
  format,
  nextAiringEpisode: next,
}: Unreleased): number | null =>
  next?.episode === 1 && format !== "MOVIE" && format !== "OVA"
    ? next.airingAt
    : null;

/**
 * A browser that doesn't know its time zone says "Etc/Unknown", which it then
 * refuses to print dates for.
 */
export function usableTimeZone(timeZone: string): string {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone });
    return timeZone;
  } catch {
    return "UTC";
  }
}

/** The day a moment is on, by default where the reader is. */
export function dayOf(time: Date, timeZone?: string) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "numeric",
    day: "numeric",
  }).formatToParts(time);
  const get = (type: string) =>
    Number(parts.find((part) => part.type === type)!.value);
  return { year: get("year"), month: get("month"), day: get("day") };
}
