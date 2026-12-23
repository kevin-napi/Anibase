import type { EmoteName } from "./emotes.ts";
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

type Activity = {
  episode: unknown;
  replies: number;
  createdAt: Date;
  lastPostAt: Date;
};

/** Whether an episode came out after anything that was said about it. */
export const airedLast = (topic: Activity): boolean =>
  Boolean(topic.episode) &&
  (topic.replies === 0 || topic.lastPostAt <= topic.createdAt);

/** What people can say about an episode, best first. */
export const SCORES: { score: number; emote: EmoteName; label: string }[] = [
  { score: 5, emote: "starry", label: "Loved it" },
  { score: 4, emote: "smile", label: "Good" },
  { score: 3, emote: "think", label: "Okay" },
  { score: 2, emote: "sweat", label: "Not great" },
  { score: 1, emote: "dead", label: "Awful" },
];

/** Checks what a browser sent, which may be anything. */
export const isScore = (value: unknown): value is number =>
  SCORES.some(({ score }) => score === value);

/** The average of the scores 1 to 5, given how many people gave each. */
export function averageOf(counts: number[]): number | null {
  const total = counts.reduce((sum, count) => sum + count, 0);
  const points = counts.reduce((sum, count, i) => sum + count * (i + 1), 0);
  return total === 0 ? null : points / total;
}

/** The face closest to an average. */
export const faceOf = (average: number): EmoteName =>
  SCORES.find(({ score }) => score === Math.round(average))!.emote;
