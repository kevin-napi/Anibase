/** Works out what someone's year in anime looked like. */
import { FIRST_YEAR, lastDay } from "./finish-day.ts";
import type { Cover, Title } from "./types.ts";

export const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

/** How many favorites there are: one for each window of the train. */
export const FAVORITES = 5;
const GENRES = 4;

type Finished = {
  mediaId: number;
  score: number | null;
  progress: number;
  finishedOn: string;
};

export type RecapMedia = {
  id: number;
  title: Title;
  coverImage: Cover;
  /** Minutes in an episode. */
  duration: number | null;
  genres: string[];
  studios: { nodes: { id: number; name: string }[] };
};

export type Tally = { name: string; count: number };

export type Recap = {
  finished: number;
  episodes: number;
  minutes: number;
  /** Anime whose length isn't known, so not in the minutes. */
  unmeasured: number;
  /** How many were finished in each month, January first. */
  months: number[];
  /** Months with the most, as indexes. */
  best: number[];
  genres: Tally[];
  /** With the id of its page. */
  studio: (Tally & { id: number }) | null;
  /** Null when nothing is rated. */
  average: number | null;
  rated: number;
  /** Best rated first. Of two with the same rating, the one finished last. */
  favorites: { media: RecapMedia; score: number }[];
};

const byCount = (a: Tally, b: Tally) =>
  b.count - a.count || a.name.localeCompare(b.name, "en");

export function makeRecap(
  rows: Finished[],
  media: Map<number, RecapMedia>,
): Recap {
  const months = MONTHS.map(() => 0);
  const genres = new Map<string, Tally>();
  const studios = new Map<number, Tally & { id: number }>();
  let episodes = 0;
  let minutes = 0;
  let unmeasured = 0;
  for (const { mediaId, progress, finishedOn } of rows) {
    months[Number(finishedOn.slice(5, 7)) - 1]++;
    episodes += progress;
    const item = media.get(mediaId);
    if (item?.duration && progress) minutes += item.duration * progress;
    else unmeasured++;
    for (const name of item?.genres ?? []) {
      const tally = genres.get(name) ?? { name, count: 0 };
      genres.set(name, { name, count: tally.count + 1 });
    }
    for (const { id, name } of item?.studios.nodes ?? []) {
      const tally = studios.get(id) ?? { id, name, count: 0 };
      studios.set(id, { ...tally, count: tally.count + 1 });
    }
  }

  const rated = rows.flatMap(({ score, ...row }) =>
    score === null ? [] : [{ ...row, score }],
  );
  const most = Math.max(...months);
  return {
    finished: rows.length,
    episodes,
    minutes,
    unmeasured,
    months,
    best: months.flatMap((count, i) => (count > 0 && count === most ? i : [])),
    genres: [...genres.values()].sort(byCount).slice(0, GENRES),
    studio: [...studios.values()].sort(byCount)[0] ?? null,
    average:
      rated.length > 0
        ? rated.reduce((sum, { score }) => sum + score, 0) / rated.length
        : null,
    rated: rated.length,
    favorites: rated
      .toSorted(
        (a, b) =>
          b.score - a.score ||
          b.finishedOn.localeCompare(a.finishedOn) ||
          a.mediaId - b.mediaId,
      )
      .flatMap(({ mediaId, score }) => {
        const item = media.get(mediaId);
        return item ? [{ media: item, score }] : [];
      })
      .slice(0, FAVORITES),
  };
}

export const amount = (count: number): string => count.toLocaleString("en-US");

/** "1 episode", "2,000 episodes". */
export const counted = (count: number, unit: string): string =>
  `${amount(count)} ${unit}${count === 1 ? "" : "s"}`;

/** In whole hours, or in minutes when it's under one. */
export function timeSpent(minutes: number): { value: number; unit: string } {
  const isShort = minutes < 60;
  const value = isShort ? minutes : Math.round(minutes / 60);
  const unit = isShort ? "minute" : "hour";
  return { value, unit: value === 1 ? unit : `${unit}s` };
}

/** "5 days and 5 hours" for the hours of timeSpent, or null under a day. */
export function inDays(minutes: number): string | null {
  const hours = Math.round(minutes / 60);
  if (hours < 24) return null;
  const days = counted(Math.floor(hours / 24), "day");
  return hours % 24 ? `${days} and ${counted(hours % 24, "hour")}` : days;
}

/** "Best month: August, with 4 finished", or null when too many share it. */
export function bestMonth({ best, months }: Recap): string | null {
  if (best.length === 0 || best.length > 2) return null;
  const names = best.map((month) => MONTHS[month]).join(" and ");
  const count = amount(months[best[0]]);
  return best.length === 1
    ? `Best month: ${names}, with ${count} finished`
    : `Best months: ${names}, with ${count} each`;
}

/** What both fonts in src/assets have: letters of most languages in Europe. */
const DRAWABLE =
  /^[ -~\u00a1-\u00ac\u00ae-\u0107\u010a-\u0113\u0116-\u011b\u011e-\u0123\u0126\u0127\u012a\u012b\u012e-\u0133\u0136\u0137\u0139-\u013e\u0141-\u0148\u014a-\u014d\u0150-\u015b\u015e-\u0161\u0164\u0165\u016a-\u017e\u0218-\u021b\u2013\u2014\u2018-\u201a\u201c-\u201e\u2022\u2026]+$/;

/**
 * The line above the year on the poster. Without emoji, and without a name that
 * has letters our fonts don't: Google would be asked for those, name and all.
 */
export function posterTitle(name: string): string {
  const plain = name
    .normalize("NFC")
    .replace(
      /[\p{Extended_Pictographic}\p{Emoji_Modifier}\p{Regional_Indicator}\u200d\u20e3\ufe0f\u{e0020}-\u{e007f}]/gu,
      "",
    )
    .replace(/\s+/g, " ")
    .trim();
  return DRAWABLE.test(plain) ? `${plain}'s year in anime` : NAMELESS_TITLE;
}

export const NAMELESS_TITLE = "My year in anime";

const parseYear = (value: unknown): number | null =>
  typeof value === "string" && /^(19|20)\d{2}$/.test(value)
    ? Number(value)
    : null;

/** People look back on a year until the end of January. */
const LOOK_BACK_MS = 31 * 86_400_000;

/** The years to choose from, newest first, and the one to show. */
export function pickYear(
  value: unknown,
  /** Those with something finished. */
  years: number[],
  now = Date.now(),
): { year: number; choices: number[] } {
  const latest = Number(lastDay(now).slice(0, 4));
  const usual = new Date(now - LOOK_BACK_MS).getUTCFullYear();
  const parsed = parseYear(value);
  const asked =
    parsed && parsed >= FIRST_YEAR && parsed <= latest ? parsed : null;
  const year =
    asked ??
    (years.length === 0 || years.includes(usual) ? usual : Math.max(...years));
  const choices = new Set([...years, latest, latest - 1, year]);
  return { year, choices: [...choices].sort((a, b) => b - a) };
}

/** The months of a year that have started somewhere, given the last day there is. */
export function monthsUntil(year: number, last: string): number {
  const [lastYear, lastMonth] = last.split("-").map(Number);
  if (year < lastYear) return 12;
  return year > lastYear ? 0 : lastMonth;
}
