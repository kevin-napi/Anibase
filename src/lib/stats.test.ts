import assert from "node:assert/strict";
import { test } from "node:test";
import {
  longTime,
  makeStats,
  shortTime,
  standout,
  type StatsMedia,
  type StatsRow,
} from "./stats.ts";

const show = (id: number, more: Partial<StatsMedia> = {}): StatsMedia => ({
  id,
  title: { romaji: `Show ${id}`, english: null },
  coverImage: { extraLarge: null, color: null },
  status: "FINISHED",
  duration: 24,
  averageScore: null,
  seasonYear: 2020,
  startDate: { year: 2020 },
  genres: [],
  studios: { nodes: [] },
  ...more,
});
const row = (
  mediaId: number,
  progress: number,
  score: number | null = null,
  status: StatsRow["status"] = "completed",
): StatsRow => ({ mediaId, progress, score, status });
const stats = (
  rows: StatsRow[],
  media: StatsMedia[],
  kind: "anime" | "manga" = "anime",
) => makeStats(kind, rows, new Map(media.map((item) => [item.id, item])));

test("a list adds up", () => {
  const result = stats(
    [
      row(1, 12, 8),
      row(2, 3, null, "dropped"),
      row(3, 0, 6, "planning"), // Scored without watching it.
      row(4, 5, 10, "watching"), // Not out yet, so that can't be.
      row(5, 2, 9), // AniList doesn't have it any more.
      row(6, 0), // Completed, but nobody knows how long it is.
    ],
    [
      show(1),
      show(2, { duration: 100 }),
      show(3),
      show(4, { status: "NOT_YET_RELEASED" }),
      show(6),
    ],
  );
  assert.equal(result.started, 4);
  assert.equal(result.finished, 3);
  assert.equal(result.progress, 12 + 3 + 2);
  assert.equal(result.minutes, 12 * 24 + 300);
  assert.equal(result.unmeasured, 2);
  assert.deepEqual(result.scores, [0, 0, 0, 0, 0, 1, 0, 1, 1, 0]);
  assert.equal(result.average, 23 / 3);
  assert.deepEqual(
    result.longest.map(({ media, amount }) => [media.id, amount]),
    [
      [2, 300],
      [1, 288],
    ],
  );
});

test("manga go by chapters", () => {
  const rows = [row(1, 10), row(2, 200, null, "watching"), row(3, 0)];
  const result = stats(
    rows,
    [1, 2, 3].map((id) => show(id, { duration: null })),
    "manga",
  );
  assert.equal(result.minutes, 0);
  assert.equal(result.unmeasured, 1);
  assert.deepEqual(
    result.longest.map(({ media, amount }) => [media.id, amount]),
    [
      [2, 200],
      [1, 10],
    ],
  );
});

test("an empty list has nothing to say", () => {
  const result = stats([], []);
  assert.equal(result.average, null);
  assert.deepEqual(result.years, []);
  assert.deepEqual(result.mostGenres, []);
  assert.equal(result.mostStudio, null);
  assert.equal(result.bestStudio, null);
});

test("years have no gaps, and the oldest share a stop", () => {
  const years = (...found: (number | null)[]) =>
    stats(
      found.map((_, i) => row(i, 1)),
      found.map((year, i) =>
        show(i, { seasonYear: null, startDate: { year } }),
      ),
    ).years.map(({ year, isOlder, count }) =>
      isOlder ? `to ${year}: ${count}` : `${year}: ${count}`,
    );
  assert.deepEqual(years(2020, 2022, 2022, null), [
    "2020: 1",
    "2021: 0",
    "2022: 2",
  ]);
  const all = years(2026, 2011, 2010, 1988);
  assert.equal(all.length, 17);
  assert.deepEqual(all.slice(0, 2), ["to 2010: 2", "2011: 1"]);
  assert.equal(years(2026, 2011).length, 16);
  // One that starts in December belongs to the winter after it.
  const winter = show(1, { seasonYear: 2025, startDate: { year: 2024 } });
  assert.equal(stats([row(1, 1)], [winter]).years[0].year, 2025);
});

test("a favorite takes five scores", () => {
  const of = (name: string, id: number) => ({
    genres: [name],
    studios: { nodes: [{ id, name: `Studio ${name}` }] },
  });
  const media = [
    ...[1, 2, 3, 4].map((id) => show(id, of("Horror", 1))),
    ...[11, 12, 13, 14, 15].map((id) => show(id, of("Action", 2))),
    ...[21, 22, 23, 24, 25, 26].map((id) => show(id, of("Comedy", 3))),
  ];
  const score = (id: number) => (id < 10 ? 10 : id < 20 ? 9 : 5);
  const result = stats(
    media.map(({ id }) => row(id, 1, score(id))),
    media,
  );
  const names = (groups: { name: string }[]) => groups.map(({ name }) => name);
  assert.deepEqual(names(result.mostGenres), ["Comedy", "Action", "Horror"]);
  assert.deepEqual(names(result.bestGenres), ["Action", "Comedy"]);
  assert.equal(result.bestGenres[0].average, 9);
  assert.deepEqual([result.mostStudio?.id, result.mostStudio?.count], [3, 6]);
  assert.deepEqual([result.bestStudio?.id, result.bestStudio?.average], [2, 9]);
  // Of two with the same average, the one with more scores goes first.
  const tied = stats(
    media.slice(4).map(({ id }) => row(id, 1, 7)),
    media,
  );
  assert.deepEqual(names(tied.bestGenres), ["Comedy", "Action"]);
  // Scoring what you haven't started counts for the average alone.
  const planned = stats(
    [11, 12, 13, 14, 15].map((id) => row(id, 0, 9, "planning")),
    media,
  );
  assert.deepEqual(planned.mostGenres, []);
  assert.equal(planned.mostStudio, null);
  assert.deepEqual(names(planned.bestGenres), ["Action"]);
});

test("the lists are short, and ties go in a steady order", () => {
  const names = ["H", "G", "F", "E", "D", "C", "B", "A"];
  const media = [5, 4, 3, 2, 1].map((id) => show(id, { genres: names }));
  const result = stats(
    media.map(({ id }) => row(id, 1, 7)),
    media,
  );
  const first = ["A", "B", "C", "D", "E", "F"];
  assert.deepEqual(
    result.mostGenres.map(({ name }) => name),
    first,
  );
  assert.deepEqual(
    result.bestGenres.map(({ name }) => name),
    first,
  );
  assert.deepEqual(
    result.longest.map((ride) => ride.media.id),
    [1, 2, 3, 4],
  );
});

test("opinions are what differs most from everyone's", () => {
  const everyone = [83, 60, 70, 50, 95, 90, 80, null, 88, 67];
  const mine = [9, 9, 10, 5, 7, 6, 7, 10, 9, 6];
  const result = stats(
    mine.map((score, id) => row(id, 1, score)),
    everyone.map((averageScore, id) => show(id, { averageScore })),
  );
  const ids = (list: { media: StatsMedia }[]) => list.map((o) => o.media.id);
  // Of two as far off, the more extreme score goes first.
  assert.deepEqual(ids(result.above), [2, 1, 0]);
  assert.deepEqual(ids(result.below), [5, 4, 6]);
  assert.equal(result.above[2].everyone, 83);
  // Agreeing with everyone is neither.
  const same = stats([row(3, 1, 5)], [show(3, { averageScore: 50 })]);
  assert.deepEqual([same.above, same.below], [[], []]);
});

test("only something that stands out does", () => {
  assert.equal(standout([1, 3, 2]), 3);
  assert.equal(standout([3, 3, 2]), 3);
  assert.equal(standout([3, 3, 3]), null);
  assert.equal(standout(["9.5", "10.0"]), "10.0");
  assert.equal(standout([]), null);
});

test("time is in what fits", () => {
  const long = (minutes: number) => Object.values(longTime(minutes)).join(" ");
  assert.equal(long(0), "0 minutes");
  assert.equal(long(1), "1 minute");
  assert.equal(long(119), "119 minutes");
  assert.equal(long(120), "2 hours");
  assert.equal(long(2 * 1440 - 1), "47 hours");
  assert.equal(long(96_740), "67 days");
  assert.equal(shortTime(119), "119 min");
  assert.equal(shortTime(120), "2 h");
  assert.equal(shortTime(100_000), "1,667 h");
});
