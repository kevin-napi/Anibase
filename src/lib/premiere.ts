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
 * is the day in Japan, which is often another one elsewhere. Films come out on a
 * day, for which AniList has midnight.
 */
export const premieresAt = ({
  format,
  nextAiringEpisode: next,
}: Unreleased): number | null =>
  next?.episode === 1 && format !== "MOVIE" ? next.airingAt : null;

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
