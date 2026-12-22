import assert from "node:assert/strict";
import { test } from "node:test";
import {
  boxDay,
  fillBox,
  nextBoxAt,
  RARITIES,
  RARITY_INFO,
  rollRarity,
  type Candidate,
  type RandomInt,
} from "./loot.ts";

const candidate = (id: number, favourites: number): Candidate => ({
  id,
  favourites,
  name: `Character ${id}`,
  image: "x.png",
  animeId: null,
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
  const cards = await fillBox(random, source);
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
  const cards = await fillBox(script(0, 0, 0, 0, 600, 0, 600, 0, 0, 0), {
    ranked: async () => [],
    sample: async () => batches[samples++] ?? [],
    lastRankedFavourites: 235,
  });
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
  assert.equal(samples, 4);
});

test("boxes renew at midnight UTC", () => {
  const newYearsEve = new Date("2026-12-31T23:59:59Z");
  assert.equal(boxDay(newYearsEve), "2026-12-31");
  assert.equal(nextBoxAt(newYearsEve), Date.UTC(2027, 0, 1) / 1000);
});
