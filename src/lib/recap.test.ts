import assert from "node:assert/strict";
import { test } from "node:test";
import {
  bestMonth,
  inDays,
  makeRecap,
  monthsUntil,
  pickYear,
  posterTitle,
  timeSpent,
  type RecapMedia,
} from "./recap.ts";

const show = (
  id: number,
  duration: number | null,
  genres: string[],
  studios: string[],
): [number, RecapMedia] => [
  id,
  {
    id,
    title: { romaji: `Show ${id}`, english: null },
    coverImage: { extraLarge: null, color: null },
    duration,
    genres,
    studios: {
      nodes: studios.map((name) => ({ id: name.charCodeAt(0), name })),
    },
  },
];
const media = new Map([
  show(1, 24, ["Drama", "Fantasy"], ["Madhouse"]),
  show(2, 20, ["Comedy", "Fantasy"], ["Bones"]),
  show(3, null, ["Comedy"], ["Bones", "Madhouse"]),
  show(4, 100, ["Action"], []),
]);
const row = (
  mediaId: number,
  score: number | null,
  progress: number,
  finishedOn: string,
) => ({ mediaId, score, progress, finishedOn });

test("a year adds up", () => {
  const recap = makeRecap(
    [
      row(1, 8, 12, "2026-01-31"),
      row(2, 10, 10, "2026-08-01"),
      row(3, null, 5, "2026-08-30"),
      row(4, 8, 1, "2026-12-31"),
      row(9, 10, 3, "2026-12-01"), // AniList doesn't have it any more.
    ],
    media,
  );
  assert.equal(recap.finished, 5);
  assert.equal(recap.episodes, 12 + 10 + 5 + 1 + 3);
  assert.equal(recap.minutes, 12 * 24 + 10 * 20 + 100);
  assert.equal(recap.unmeasured, 2);
  assert.deepEqual(recap.months, [1, 0, 0, 0, 0, 0, 0, 2, 0, 0, 0, 2]);
  assert.deepEqual(recap.best, [7, 11]);
  assert.deepEqual(
    recap.genres.map(({ name, count }) => `${name} ${count}`),
    ["Comedy 2", "Fantasy 2", "Action 1", "Drama 1"],
  );
  assert.equal(recap.studio?.name, "Bones");
  assert.equal(recap.studio?.count, 2);
  assert.equal(recap.average, (8 + 10 + 8 + 10) / 4);
  assert.equal(recap.rated, 4);
  // Of the two 8s, the later one goes first. The missing one can't be shown.
  assert.deepEqual(
    recap.favorites.map((item) => item.media.id),
    [2, 4, 1],
  );
  assert.equal(
    bestMonth(recap),
    "Best months: August and December, with 2 each",
  );
});

test("a year with nothing in it doesn't break", () => {
  const recap = makeRecap([], media);
  assert.deepEqual(
    [recap.finished, recap.minutes, recap.average, recap.studio],
    [0, 0, null, null],
  );
  assert.deepEqual([recap.best, recap.favorites], [[], []]);
  assert.equal(bestMonth(recap), null);
});

test("a best month needs to stand out", () => {
  const only = makeRecap([row(1, null, 12, "2026-03-05")], media);
  assert.equal(bestMonth(only), "Best month: March, with 1 finished");
  const even = ["2026-01-01", "2026-02-01", "2026-03-01"];
  const flat = makeRecap(
    even.map((day) => row(1, null, 12, day)),
    media,
  );
  assert.equal(bestMonth(flat), null);
});

test("time reads well at every length", () => {
  const text = (minutes: number) => {
    const { value, unit } = timeSpent(minutes);
    return `${value} ${unit}`;
  };
  assert.equal(text(0), "0 minutes");
  assert.equal(text(1), "1 minute");
  assert.equal(text(59), "59 minutes");
  assert.equal(text(60), "1 hour");
  assert.equal(text(7488), "125 hours");
  assert.equal(inDays(7488), "5 days and 5 hours");
  assert.equal(inDays(23 * 60), null);
  assert.equal(inDays(24 * 60), "1 day");
  assert.equal(inDays(25 * 60), "1 day and 1 hour");
});

test("a poster has no emoji in its title", () => {
  assert.equal(posterTitle("Ann 2"), "Ann 2's year in anime");
  assert.equal(posterTitle("🚃 佐藤 👨‍👩‍👧 #1"), "佐藤 #1's year in anime");
  for (const name of ["🚃", "🇯🇵👍🏽 ❤️", " "]) {
    assert.equal(posterTitle(name), "My year in anime");
  }
});

test("the latest year with something in it comes first", () => {
  assert.deepEqual(pickYear(undefined, [2024, 2026], 2027), {
    year: 2026,
    choices: [2027, 2026, 2024],
  });
  assert.equal(pickYear("2024", [2024, 2026], 2027).year, 2024);
  // There's always this year and the last one, to fill in.
  assert.equal(pickYear("2026", [], 2027).year, 2026);
  assert.equal(pickYear(undefined, [], 2027).year, 2027);
  for (const bad of ["1999", "2028", "x", "", ["2024"], "2024 "]) {
    assert.equal(pickYear(bad, [2024, 2026], 2027).year, 2026);
  }
});

test("months to pick from are the ones that have started", () => {
  assert.equal(monthsUntil(2025, "2026-04-01"), 12);
  assert.equal(monthsUntil(2026, "2026-04-01"), 4);
  assert.equal(monthsUntil(2027, "2026-04-01"), 0);
});
