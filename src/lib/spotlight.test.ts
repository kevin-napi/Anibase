import assert from "node:assert/strict";
import { test } from "node:test";
import {
  guessSpotlight,
  monthOf,
  pickSpotlight,
  toSpotlights,
  twoMonthsBefore,
} from "./spotlight.ts";

const show = (
  id: number,
  image: string | null = `https://x.test/${id}.png`,
) => ({
  id,
  title: { english: `Show ${id}`, romaji: null },
  characters: {
    nodes: [{ name: { full: `Hero ${id}` }, image: { large: image } }],
  },
});
const spotlights = (...ids: number[]) =>
  toSpotlights(ids.map((id) => show(id)));

test("shows without a portrait are skipped", () => {
  const shows = [show(1, null), show(2, "https://x.test/default.jpg"), show(3)];
  const nobody = { ...show(4), characters: { nodes: [] } };
  assert.deepEqual(toSpotlights([...shows, nobody]), [
    {
      animeId: 3,
      animeTitle: { english: "Show 3", romaji: null },
      name: "Hero 3",
      image: "https://x.test/3.png",
    },
  ]);
});

test("months are in UTC, and two back can be last year", () => {
  assert.equal(monthOf(new Date("2027-01-01T00:30:00+01:00")), "2026-12");
  assert.equal(monthOf(new Date("2027-01-01T00:00:00Z")), "2027-01");
  assert.equal(twoMonthsBefore("2026-12"), "2026-10");
  assert.equal(twoMonthsBefore("2027-01"), "2026-11");
  assert.equal(twoMonthsBefore("2027-02"), "2026-12");
});

test("picks the most popular anime that wasn't shown lately", () => {
  const pick = (ids: number[], recent: number[]) =>
    pickSpotlight(spotlights(...ids), recent)?.animeId;
  assert.equal(pick([1, 2, 3], []), 1);
  assert.equal(pick([1, 2, 3], [1]), 2);
  assert.equal(pick([3, 1, 2], [2, 1]), 3);
  // The last season's anime don't matter.
  assert.equal(pick([1, 2, 3], [8, 9]), 1);
  // With too few, the one from the longest ago.
  assert.equal(pick([1, 2], [2, 1]), 1);
  assert.equal(pick([1, 2], [1, 2]), 2);
  assert.equal(pick([1], [1, 1]), 1);
  assert.equal(pick([], [1]), undefined);
});

test("a guess is another anime each month of a season", () => {
  const guess = (ids: number[], month: string) =>
    guessSpotlight(spotlights(...ids), month)?.animeId;
  assert.deepEqual(
    ["2026-10", "2026-11", "2026-12", "2027-01"].map((month) =>
      guess([1, 2, 3, 4], month),
    ),
    [1, 2, 3, 1],
  );
  assert.equal(guess([1, 2], "2026-12"), 1);
  assert.equal(guess([], "2026-12"), undefined);
});
