/** Works out what someone's whole list of anime or manga says about them. */
import { isUnreleased, type ListStatus } from "./list.ts";
import type { Cover, MediaKind, Title } from "./types.ts";

/** How many scores it takes for an average to say something. */
export const ENOUGH_SCORES = 5;
const GENRES = 6;
const OPINIONS = 3;
const RIDES = 4;
/** Stops for years of their own. Everything before shares one. */
const YEARS = 16;

export type StatsRow = {
  mediaId: number;
  status: ListStatus;
  score: number | null;
  progress: number;
};

export type StatsMedia = {
  id: number;
  title: Title;
  coverImage: Cover;
  status: string | null;
  /** Minutes in an episode. Never known for manga. */
  duration: number | null;
  /** What everyone on AniList gave it, out of 100. */
  averageScore: number | null;
  seasonYear: number | null;
  startDate: { year: number | null };
  genres: string[];
  studios: { nodes: { id: number; name: string }[] };
};

/** Something many titles share, with how many were started and scored. */
type Group = { name: string; count: number; scored: number; average: number };

export type Studio = Group & { id: number };

export type Stats = {
  finished: number;
  /** Episodes or chapters. */
  progress: number;
  started: number;
  minutes: number;
  /** Anime whose length isn't known, so not in the minutes. */
  unmeasured: number;
  /** Null when nothing is scored. */
  average: number | null;
  /** How many got each score, from 1 to 10. */
  scores: number[];
  /** Titles by the year they came out, without gaps between the years. */
  years: { year: number; isOlder: boolean; count: number }[];
  mostGenres: Group[];
  bestGenres: Group[];
  mostStudio: Studio | null;
  bestStudio: Studio | null;
  /** What took the most minutes, or chapters. */
  longest: { media: StatsMedia; amount: number }[];
  /** Scored furthest above and below everyone else, whose score is out of 10. */
  above: Opinion[];
  below: Opinion[];
};

export type Opinion = { media: StatsMedia; score: number; everyone: number };

type Tally = { id: number; name: string; count: number; scores: number[] };

const sum = (numbers: number[]) => numbers.reduce((a, b) => a + b, 0);

/** Adds a title to the genre or studio it belongs to. */
function add<K>(
  tallies: Map<K, Tally>,
  key: K,
  { id, name }: { id: number; name: string },
  isStarted: boolean,
  score: number | null,
) {
  const tally = tallies.get(key) ?? { id, name, count: 0, scores: [] };
  if (isStarted) tally.count++;
  if (score !== null) tally.scores.push(score);
  tallies.set(key, tally);
}

const toGroups = <K>(tallies: Map<K, Tally>): Studio[] =>
  [...tallies.values()].map(({ scores, ...tally }) => ({
    ...tally,
    scored: scores.length,
    average: scores.length > 0 ? sum(scores) / scores.length : 0,
  }));

const byName = (a: Group, b: Group) => a.name.localeCompare(b.name, "en");

const byCount = <G extends Group>(groups: G[]): G[] =>
  groups
    .filter(({ count }) => count > 0)
    .sort((a, b) => b.count - a.count || byName(a, b));

const byAverage = <G extends Group>(groups: G[]): G[] =>
  groups
    .filter(({ scored }) => scored >= ENOUGH_SCORES)
    .sort(
      (a, b) => b.average - a.average || b.scored - a.scored || byName(a, b),
    );

function toYears(found: number[]): Stats["years"] {
  if (found.length === 0) return [];
  const last = Math.max(...found);
  const first = Math.max(Math.min(...found), last - YEARS + 1);
  const older = found.filter((year) => year < first).length;
  const years = Array.from({ length: last - first + 1 }, (_, i) => ({
    year: first + i,
    isOlder: false,
    count: found.filter((year) => year === first + i).length,
  }));
  return older > 0
    ? [{ year: first - 1, isOlder: true, count: older }, ...years]
    : years;
}

export function makeStats(
  kind: MediaKind,
  /** Everything started, finished or scored. */
  rows: StatsRow[],
  media: Map<number, StatsMedia>,
): Stats {
  const genres = new Map<string, Tally>();
  const studios = new Map<number, Tally>();
  const scores = Array.from({ length: 10 }, () => 0);
  const years: number[] = [];
  const longest: Stats["longest"] = [];
  const opinions: Opinion[] = [];
  let finished = 0;
  let progress = 0;
  let started = 0;
  let minutes = 0;
  let unmeasured = 0;

  for (const row of rows) {
    const { score } = row;
    const item = media.get(row.mediaId);
    // Nobody can have seen it, whatever their list says.
    if (item && isUnreleased(item)) continue;
    const isStarted = row.progress > 0 || row.status === "completed";
    if (score !== null) scores[score - 1]++;
    if (isStarted) {
      started++;
      progress += row.progress;
      if (row.status === "completed") finished++;
      const spent = (item?.duration ?? 0) * row.progress;
      minutes += spent;
      if (spent === 0) unmeasured++;
      const amount = kind === "anime" ? spent : row.progress;
      if (item && amount > 0) longest.push({ media: item, amount });
      const year = item?.seasonYear ?? item?.startDate.year;
      if (year) years.push(year);
    }
    if (!item) continue;
    for (const name of item.genres) {
      add(genres, name, { id: 0, name }, isStarted, score);
    }
    for (const studio of item.studios.nodes) {
      add(studios, studio.id, studio, isStarted, score);
    }
    if (score !== null && item.averageScore) {
      opinions.push({ media: item, score, everyone: item.averageScore / 10 });
    }
  }

  const scored = sum(scores);
  /** In tenths, as fractions like 9 - 8.3 come out slightly off. */
  const gap = ({ score, everyone }: Opinion) =>
    Math.round((score - everyone) * 10);
  const furthest = (sign: 1 | -1) =>
    opinions
      .filter((opinion) => gap(opinion) * sign > 0)
      .sort(
        (a, b) =>
          (gap(b) - gap(a)) * sign ||
          (b.score - a.score) * sign ||
          a.media.id - b.media.id,
      )
      .slice(0, OPINIONS);
  const genreGroups = toGroups(genres);
  const studioGroups = toGroups(studios);
  return {
    finished,
    progress,
    started,
    minutes,
    unmeasured,
    average:
      scored > 0
        ? sum(scores.map((count, i) => count * (i + 1))) / scored
        : null,
    scores,
    years: toYears(years),
    mostGenres: byCount(genreGroups).slice(0, GENRES),
    bestGenres: byAverage(genreGroups).slice(0, GENRES),
    mostStudio: byCount(studioGroups)[0] ?? null,
    bestStudio: byAverage(studioGroups)[0] ?? null,
    longest: longest
      .sort((a, b) => b.amount - a.amount || a.media.id - b.media.id)
      .slice(0, RIDES),
    above: furthest(1),
    below: furthest(-1),
  };
}

/** The highest of some values, or null when more than two share it. */
export function standout<V extends number | string>(values: V[]): V | null {
  if (values.length === 0) return null;
  const [best] = values.toSorted((a, b) => Number(b) - Number(a));
  return values.filter((value) => value === best).length > 2 ? null : best;
}

const plural = (value: number, unit: string) =>
  value === 1 ? unit : `${unit}s`;

/** In whole days, or in hours or minutes when it's under two of those. */
export function longTime(minutes: number): { value: number; unit: string } {
  const [size, unit] =
    minutes >= 2 * 1440
      ? [1440, "day"]
      : minutes >= 2 * 60
        ? [60, "hour"]
        : [1, "minute"];
  const value = Math.floor(minutes / size);
  return { value, unit: plural(value, unit) };
}

/** "192 h", or "24 min" when it's under an hour. */
export const shortTime = (minutes: number): string =>
  minutes < 60
    ? `${minutes} min`
    : `${Math.round(minutes / 60).toLocaleString("en-US")} h`;
