import assert from "node:assert/strict";
import { test } from "node:test";
import { dueEpisodes, episodeTitle, recentRange } from "./episodes.ts";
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
