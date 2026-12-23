import assert from "node:assert/strict";
import { test } from "node:test";
import {
  boxDay,
  fillBox,
  longestStreak,
  nextBoxAt,
  parseLineup,
  parseTrade,
  RARITIES,
  RARITY_INFO,
  rollRarity,
  streakOf,
  type Candidate,
  type RandomInt,
} from "./loot.ts";

const candidate = (id: number, favourites: number): Candidate => ({
  id,
  favourites,
  name: `Character ${id}`,
  image: "x.png",
  series: { english: null, romaji: "Series" },
});
/** Plays back fixed numbers, then zeros. */
const script =
  (...values: number[]): RandomInt =>
  () =>
    values.shift() ?? 0;

test("every roll gives each rarity exactly its share", () => {
  const counts = Object.fromEntries(RARITIES.map((rarity) => [rarity, 0]));
  for (let i = 0; i < 1000; i++) counts[rollRarity(() => i)]++;
  for (const rarity of RARITIES) {
    assert.equal(counts[rarity], RARITY_INFO[rarity].chance);
  }
});

test("ranked rarities come from their own part of the ranking", async () => {
  const pages: number[] = [];
  const source = {
    ranked: async (page: number) => {
      pages.push(page);
      return [candidate(page, 9999)];
    },
    sample: async () => [],
    lastRankedFavourites: 235,
  };
  // Each slot: rarity roll, page, character. First and last page of a rarity.
  const random = script(
    999,
    0,
    0,
    999,
    1,
    0,
    960,
    0,
    0,
    960,
    17,
    0,
    830,
    79,
    0,
  );
  const cards = await fillBox(random, source, 5);
  assert.deepEqual(pages, [1, 2, 3, 20, 100]);
  assert.deepEqual(
    cards.map((card) => card.rarity),
    ["headliner", "headliner", "backstage", "backstage", "front_row"],
  );
});

test("sampled rarities respect favourites and never repeat a character", async () => {
  let samples = 0;
  const batches = [
    [candidate(1, 0), candidate(2, 9), candidate(3, 235)],
    [candidate(1, 0), candidate(4, 10), candidate(5, 234), candidate(6, 3)],
  ];
  const cards = await fillBox(
    script(0, 0, 0, 0, 600, 0, 600, 0, 0, 0),
    {
      ranked: async () => [],
      sample: async () => batches[samples++] ?? [],
      lastRankedFavourites: 235,
    },
    5,
  );
  assert.deepEqual(
    cards.map(({ id, rarity }) => [id, rarity]),
    [
      [1, "standing_room"],
      [2, "standing_room"],
      [4, "balcony"],
      [5, "balcony"],
      [6, "standing_room"],
    ],
  );
  assert.equal(samples, 2);
});

test("gives up instead of asking AniList forever", async () => {
  let samples = 0;
  await assert.rejects(
    fillBox(() => 0, {
      ranked: async () => [],
      sample: async () => (samples++, []),
      lastRankedFavourites: 235,
    }),
  );
  assert.equal(samples, 8);
});

test("boxes renew at midnight UTC", () => {
  const newYearsEve = new Date("2026-12-31T23:59:59Z");
  assert.equal(boxDay(newYearsEve), "2026-12-31");
  assert.equal(nextBoxAt(newYearsEve), Date.UTC(2027, 0, 1) / 1000);
});

test("a double box holds twenty different characters", async () => {
  const batch = Array.from({ length: 25 }, (_, i) => candidate(i, 0));
  const cards = await fillBox(
    () => 0,
    {
      ranked: async () => [],
      sample: async () => batch,
      lastRankedFavourites: 235,
    },
    20,
  );
  assert.equal(new Set(cards.map((card) => card.id)).size, 20);
});

/** The given days of December 2026, newest first. */
const december = (...days: number[]) =>
  days.map((day) => `2026-12-${String(day).padStart(2, "0")}`);

test("every seventh box of a streak is double", () => {
  const today = "2026-12-22";
  assert.deepEqual(streakOf([], today), {
    length: 0,
    progress: 0,
    isDoubleToday: false,
  });
  // Six so far, today's still to open.
  assert.deepEqual(streakOf(december(21, 20, 19, 18, 17, 16), today), {
    length: 6,
    progress: 6,
    isDoubleToday: true,
  });
  assert.deepEqual(streakOf(december(22, 21, 20, 19, 18, 17, 16), today), {
    length: 7,
    progress: 7,
    isDoubleToday: true,
  });
  const eighth = streakOf(december(22, 21, 20, 19, 18, 17, 16, 15), today);
  assert.deepEqual([eighth.progress, eighth.isDoubleToday], [1, false]);
});

test("a streak survives one missed day, not two", () => {
  const today = "2026-12-22";
  assert.equal(streakOf(december(20, 18, 17), today).length, 3);
  assert.equal(streakOf(december(19, 18, 17), today).length, 0);
  assert.equal(streakOf(december(22, 21, 18, 17), today).length, 2);
  assert.equal(streakOf(["2026-12-31"], "2027-01-01").length, 1);
});

test("a trade needs exactly ten different cards", () => {
  const keys = Array.from({ length: 10 }, (_, i) => `2026-12-22:${i}`);
  assert.deepEqual(parseTrade(keys)?.[9], { day: "2026-12-22", slot: 9 });
  assert.equal(parseTrade(keys.slice(1)), null);
  assert.equal(parseTrade([...keys, "2026-12-21:0"]), null);
  assert.equal(parseTrade([...keys.slice(1), keys[1]]), null);
  assert.equal(parseTrade([...keys, keys[0]]), null);
  assert.equal(parseTrade([...keys.slice(1), "2026-99-99:0"]), null);
  assert.equal(parseTrade([...keys.slice(1), "x"]), null);
  assert.equal(parseTrade("2026-12-22:0"), null);
});

test("the lineup covers exactly the ranks each rarity is drawn from", () => {
  assert.deepEqual(parseLineup({}), {
    rarity: "headliner",
    page: 1,
    pages: 2,
    rankPage: 1,
  });
  const last = { rarity: "backstage", page: "99" };
  assert.deepEqual(parseLineup(last), {
    rarity: "backstage",
    page: 18,
    pages: 18,
    rankPage: 20,
  });
  assert.equal(parseLineup({ rarity: "front_row", page: "-1" }).rankPage, 21);
  assert.equal(parseLineup({ rarity: "balcony" }).rarity, "headliner");
});

test("the longest streak counts, even once it's over", () => {
  const days = (...numbers: number[]) =>
    numbers.map((day) => `2026-12-${String(day).padStart(2, "0")}`);
  assert.equal(longestStreak([]), 0);
  assert.equal(longestStreak(days(20)), 1);
  // One missed day is fine, two aren't.
  assert.equal(longestStreak(days(20, 18, 17)), 3);
  assert.equal(longestStreak(days(20, 17, 16)), 2);
  // A new streak doesn't take away an older, longer one.
  assert.equal(longestStreak(days(28, 27, 20, 19, 18, 16, 10)), 4);
});
