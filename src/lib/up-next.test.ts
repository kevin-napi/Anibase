import assert from "node:assert/strict";
import { test } from "node:test";
import { episodesOut, UP_NEXT, upNext, type UpNextMedia } from "./up-next.ts";

const NOW = Date.parse("2027-01-01T12:00Z");
const DAY = 86_400;
/** An episode some days from now, or before that, the way AniList says it. */
const at = (episode: number, days: number) => ({
  episode,
  airingAt: NOW / 1000 + days * DAY,
});

const show = (id: number, more: Partial<UpNextMedia> = {}): UpNextMedia => ({
  id,
  title: { romaji: `Show ${id}`, english: null },
  coverImage: { extraLarge: null, color: null },
  status: "FINISHED",
  episodes: 12,
  nextAiringEpisode: null,
  lastAired: null,
  ...more,
});
/** One that's on, with an episode a week. */
const airing = (id: number, episode: number, days: number, episodes = 12) =>
  show(id, {
    status: "RELEASING",
    episodes,
    nextAiringEpisode: at(episode, days),
    lastAired: episode > 1 ? at(episode - 1, days - 7) : null,
  });

const next = (...shows: [UpNextMedia, number][]) =>
  upNext(
    shows.map(([{ id }, progress]) => ({ mediaId: id, progress })),
    new Map(shows.map(([media]) => [media.id, media])),
    NOW,
  );

test("only episodes that are out count", () => {
  assert.equal(episodesOut(airing(1, 8, 3), NOW), 7);
  assert.equal(episodesOut(airing(1, 8, 0), NOW), 8);
  assert.equal(episodesOut(airing(1, 8, -0.1), NOW), 8);
  assert.equal(episodesOut(airing(1, 1, 3), NOW), 0);
  assert.equal(episodesOut(show(1), NOW), 12);
  assert.equal(episodesOut(show(1, { episodes: null }), NOW), null);
  assert.equal(episodesOut(show(1, { status: "HIATUS" }), NOW), null);
  // AniList can be without a schedule, or behind with the total.
  const unplanned = { status: "RELEASING", lastAired: at(4, -2) };
  assert.equal(episodesOut(show(1, unplanned), NOW), 4);
  assert.equal(episodesOut(airing(1, 14, 3), NOW), 12);
  assert.equal(episodesOut(show(1, { status: "NOT_YET_RELEASED" }), NOW), 0);
});

test("the next episode shows with what's left", () => {
  const [item] = next([show(5), 3]);
  assert.deepEqual(item, {
    id: 5,
    title: "Show 5",
    cover: { extraLarge: null, color: null },
    episode: 4,
    watched: 0.25,
    isNew: false,
    label: "9 episodes to watch",
  });
  assert.equal(next([show(1), 11])[0].label, "1 episode to watch");
  assert.equal(
    next([show(1, { episodes: 1500 }), 0])[0].label,
    "1,500 episodes to watch",
  );
  // Without a schedule, only how far they are is known.
  const [paused] = next([show(1, { status: "HIATUS" }), 3]);
  assert.equal(paused.label, "3 of 12 episodes");
  const [endless] = next([show(1, { status: "HIATUS", episodes: null }), 3]);
  assert.deepEqual([endless.label, endless.watched], ["3 episodes", null]);
});

test("nothing shows without an episode to watch", () => {
  assert.deepEqual(
    next(
      [show(1), 12],
      [show(2), 15],
      [airing(3, 8, 3), 7],
      [airing(7, 8, 3), 9],
      [airing(8, 14, 3), 12],
      [airing(4, 1, 3), 0],
      [show(5, { status: "NOT_YET_RELEASED" }), 1],
      [show(6, { status: "HIATUS" }), 12],
    ),
    [],
  );
  // AniList leaves some out, such as removed ones.
  assert.deepEqual(upNext([{ mediaId: 9, progress: 0 }], new Map(), NOW), []);
});

test("new episodes come first, and only the newest one is new", () => {
  const items = next(
    [show(1), 3],
    [airing(2, 8, 3), 6], // One left.
    [airing(3, 8, 3), 5], // Two left.
    [airing(4, 8, -0.1), 7], // Aired a moment ago.
    [
      show(5, {
        status: "RELEASING",
        nextAiringEpisode: at(8, 35),
        lastAired: at(7, -1),
      }),
      6,
    ], // Out just before a break.
    [show(6, { status: "RELEASING", nextAiringEpisode: at(8, 8) }), 6], // Weeks into one.
    [show(7, { lastAired: at(12, -6.9) }), 11], // The finale.
    [show(8, { lastAired: at(12, -7.1) }), 11],
  );
  assert.deepEqual(
    items.map(({ id, isNew }) => [id, isNew]),
    [
      [2, true],
      [4, true],
      [5, true],
      [7, true],
      [1, false],
      [3, false],
    ],
  );
});

test("a new episode makes it onto a full strip", () => {
  const items = next(
    ...Array.from({ length: 9 }, (_, i): [UpNextMedia, number] => [
      show(i + 1),
      0,
    ]),
    [airing(20, 8, 3), 6],
  );
  assert.equal(items.length, UP_NEXT);
  assert.deepEqual(
    items.map(({ id }) => id),
    [20, 1, 2, 3, 4, 5],
  );
});
