import { currentSeason, nextSeason, type SeasonOfYear } from "./format.ts";
import type { ListEntry } from "./list";
import { premieresAt, type FuzzyDate } from "./premiere.ts";
import type { Cover, Season, Title } from "./types";

/** An anime that hasn't started yet. */
export type UpcomingAnime = {
  id: number;
  title: Title;
  coverImage: Cover;
  format: string | null;
  studio: string | null;
  /** The day in Japan. */
  startDate: FuzzyDate;
  /** When the first episode airs, in Unix seconds. */
  airingAt: number | null;
  /** The seasons right before it. */
  prequels: number[];
};
/** hasMore when AniList knows of more than we asked for. */
export type UpcomingGroup = { anime: UpcomingAnime[]; hasMore: boolean };

const MONTH = 31 * 86_400_000;

/**
 * The next four seasons. One that just began still counts for a month, as many
 * of its anime haven't started yet.
 */
export function comingSeasons(now: Date): SeasonOfYear[] {
  const lastMonth = new Date(now.getTime() - MONTH);
  const seasons = [nextSeason(currentSeason(lastMonth))];
  while (seasons.length < 4) seasons.push(nextSeason(seasons.at(-1)!));
  return seasons;
}

/** An upcoming anime the way AniList sends it. */
export type UpcomingMedia = Omit<
  UpcomingAnime,
  "studio" | "prequels" | "airingAt"
> & {
  nextAiringEpisode: { airingAt: number; episode: number } | null;
  season: Season | null;
  popularity: number | null;
  studios: { nodes: { name: string }[] };
  relations: { edges: { relationType: string; node: { id: number } }[] };
};

export const toUpcoming = (media: UpcomingMedia): UpcomingAnime => ({
  id: media.id,
  title: media.title,
  coverImage: media.coverImage,
  format: media.format,
  startDate: media.startDate,
  airingAt: premieresAt(media),
  studio: media.studios.nodes[0]?.name ?? null,
  prequels: media.relations.edges
    .filter(({ relationType }) => relationType === "PREQUEL")
    .map(({ node }) => node.id),
});

/** Each anime without a season once, most popular first. */
export const withoutSeason = (media: UpcomingMedia[]): UpcomingMedia[] =>
  [
    ...new Map(
      media.filter(({ season }) => !season).map((item) => [item.id, item]),
    ).values(),
  ].sort((a, b) => (b.popularity ?? 0) - (a.popularity ?? 0));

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
  today: { year: number; month: number; day: number },
): string | null {
  if (!year || !month || !day) return null;
  const days =
    (Date.UTC(year, month - 1, day) -
      Date.UTC(today.year, today.month - 1, today.day)) /
    86_400_000;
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
