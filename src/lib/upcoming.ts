import { nextSeason, type SeasonOfYear } from "./format.ts";
import type { ListEntry } from "./list";
import type { Cover, Title } from "./types";

type FuzzyDate = {
  year: number | null;
  month: number | null;
  day: number | null;
};

/** An anime that hasn't started yet. */
export type UpcomingAnime = {
  id: number;
  title: Title;
  coverImage: Cover;
  format: string | null;
  studio: string | null;
  startDate: FuzzyDate;
  /** The seasons right before it. */
  prequels: number[];
};
/** hasMore when AniList knows of more than we asked for. */
export type UpcomingGroup = { anime: UpcomingAnime[]; hasMore: boolean };

/** The four seasons after the one we're in. */
export function comingSeasons(current: SeasonOfYear): SeasonOfYear[] {
  const seasons = [nextSeason(current)];
  while (seasons.length < 4) seasons.push(nextSeason(seasons.at(-1)!));
  return seasons;
}

/** "Coming in 2027", unless the seasons span two years. */
export function upcomingTitle(seasons: SeasonOfYear[]): string {
  const years = new Set(seasons.map(({ year }) => year));
  return years.size === 1 ? `Coming in ${seasons[0].year}` : "Coming up";
}

const MONTHS = "Jan Feb Mar Apr May June July Aug Sept Oct Nov Dec".split(" ");

/** As much of the date as is known; the second part is printed large. */
export function dateStub({ year, month, day }: FuzzyDate): [string, string] {
  if (year && month && day) return [MONTHS[month - 1], String(day)];
  if (year && month) return ["", MONTHS[month - 1]];
  return ["", year ? String(year) : "TBA"];
}

/** "In 18 days", when the exact date is known and hasn't passed. */
export function countdown(
  { year, month, day }: FuzzyDate,
  now: number,
): string | null {
  if (!year || !month || !day) return null;
  const today = Math.floor(now / 86_400_000);
  const days = Date.UTC(year, month - 1, day) / 86_400_000 - today;
  if (days < 0) return null;
  if (days === 0) return "Today";
  return days === 1 ? "Tomorrow" : `In ${days} days`;
}

export type Entries = Map<number, ListEntry>;

/** What someone thought of the season before, best rated first. */
export function comingBack(
  anime: UpcomingAnime[],
  entries: Entries,
): { anime: UpcomingAnime; reason: string }[] {
  const found = anime.flatMap((item) => {
    const before = item.prequels
      .map((id) => entries.get(id))
      .find(
        (entry) => entry && ["watching", "completed"].includes(entry.status),
      );
    // Someone who dropped the new season already isn't waiting for it.
    if (!before || entries.get(item.id)?.status === "dropped") return [];
    const reason = before.score
      ? `You gave the last one ${article(before.score)} ${before.score}`
      : before.status === "watching"
        ? "You're watching the last one"
        : "You finished the last one";
    return [{ anime: item, reason, score: before.score ?? 0 }];
  });
  return found
    .sort((a, b) => b.score - a.score)
    .map(({ anime, reason }) => ({ anime, reason }));
}

const article = (score: number) => (score === 8 ? "an" : "a");
