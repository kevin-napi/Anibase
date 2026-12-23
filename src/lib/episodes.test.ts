import assert from "node:assert/strict";
import { test } from "node:test";
import {
  airedLast,
  averageOf,
  dueEpisodes,
  episodeTitle,
  faceOf,
  isScore,
  recentRange,
} from "./episodes.ts";
import type { Airing } from "./types.ts";

const airing = (change: Partial<Airing> = {}): Airing => ({
  id: 1,
  title: { romaji: "Sousou no Frieren", english: "Frieren" },
  coverImage: { extraLarge: null, color: null },
  episode: 5,
  isFinale: false,
  airingAt: 1000,
  popularity: 5000,
  ...change,
});

test("episodes are due once they're out, if enough people watch", () => {
  const due = (change: Partial<Airing>, now: number) =>
    dueEpisodes([airing(change)], new Date(now * 1000)).length;
  assert.equal(due({}, 999), 0);
  assert.equal(due({}, 1000), 1);
  assert.equal(due({ popularity: 4999 }, 1000), 0);
});

test("the range covers a week and stays the same all day", () => {
  const range = recentRange(new Date("2026-12-23T01:00Z"));
  assert.deepEqual(range, recentRange(new Date("2026-12-23T23:59Z")));
  assert.equal(range.from, Date.UTC(2026, 11, 16) / 1000);
  assert.equal(range.to, Date.UTC(2026, 11, 24) / 1000);
});

test("titles name the anime and the episode, and always fit", () => {
  assert.equal(episodeTitle(airing()), "Frieren, episode 5");
  assert.equal(
    episodeTitle(airing({ isFinale: true })),
    "Frieren, episode 5 (finale)",
  );
  const long = airing({ title: { romaji: "a ".repeat(100), english: null } });
  assert.ok(episodeTitle(long).length <= 120);
  assert.match(episodeTitle(long), /a…, episode 5$/);
});

test("only whole scores from 1 to 5 count", () => {
  assert.deepEqual([1, 2, 3, 4, 5].filter(isScore), [1, 2, 3, 4, 5]);
  for (const bad of [0, 6, 1.5, "5", [5], null, NaN, { score: 5 }]) {
    assert.equal(isScore(bad), false);
  }
});

test("averages weigh every score, and have a face", () => {
  assert.equal(averageOf([0, 0, 0, 0, 0]), null);
  assert.equal(averageOf([1, 0, 0, 0, 1]), 3);
  assert.equal(averageOf([0, 0, 0, 1, 3]), 4.75);
  assert.deepEqual([1, 2.4, 3.4, 4.4, 4.5].map(faceOf), [
    "dead",
    "sweat",
    "think",
    "smile",
    "starry",
  ]);
});

test("early replies to a postponed episode don't count as the latest", () => {
  const [before, after] = [new Date(1000), new Date(2000)];
  const topic = { episode: {}, replies: 1, createdAt: before };
  assert.equal(airedLast({ ...topic, lastPostAt: after }), false);
  assert.equal(airedLast({ ...topic, lastPostAt: before }), true);
  assert.equal(airedLast({ ...topic, replies: 0, lastPostAt: after }), true);
  const other = { ...topic, episode: null, replies: 0, lastPostAt: before };
  assert.equal(airedLast(other), false);
});
