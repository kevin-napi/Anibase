import { displayTitle } from "./format.ts";
import { MAX_TITLE } from "./forum.ts";
import type { Airing } from "./types.ts";

/**
 * How many people have to have an anime on their AniList for its episodes to
 * get topics. Keeps out shorts that nobody here would talk about.
 */
const MIN_POPULARITY = 5000;

const DAY = 86_400;
/** How far to look back, for when nobody visited the forum for a while. */
const DAYS_BACK = 7;

/** Whole UTC days, so the schedule can be cached. */
export function recentRange(now: Date): { from: number; to: number } {
  const today = Math.floor(now.getTime() / 1000 / DAY);
  return { from: (today - DAYS_BACK) * DAY, to: (today + 1) * DAY };
}

/** The episodes that are out and should have a topic. */
export const dueEpisodes = (airings: Airing[], now: Date): Airing[] =>
  airings.filter(
    ({ airingAt, popularity }) =>
      airingAt * 1000 <= now.getTime() && popularity >= MIN_POPULARITY,
  );

/** "Frieren, episode 5", with long names cut to what a title can hold. */
export function episodeTitle({ title, episode, isFinale }: Airing): string {
  const end = `, episode ${episode}${isFinale ? " (finale)" : ""}`;
  const name = displayTitle(title);
  const room = MAX_TITLE - end.length;
  const isLong = name.length > room;
  return (isLong ? `${name.slice(0, room - 1).trimEnd()}…` : name) + end;
}
