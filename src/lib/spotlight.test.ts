import assert from "node:assert/strict";
import { test } from "node:test";
import { pickSpotlight } from "./spotlight.ts";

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
const pick = (shows: ReturnType<typeof show>[], month: string) =>
  pickSpotlight(shows, new Date(`2026-${month}-15T00:00:00Z`))?.animeId;

test("each month of a season features the next most popular show", () => {
  const shows = [show(1), show(2), show(3), show(4)];
  assert.deepEqual(
    ["10", "11", "12"].map((month) => pick(shows, month)),
    [1, 2, 3],
  );
});

test("shows without a portrait are skipped", () => {
  const shows = [show(1, null), show(2, "https://x.test/default.jpg"), show(3)];
  assert.equal(pick(shows, "10"), 3);
  assert.equal(pick(shows, "12"), 3);
  assert.equal(pick([], "10"), undefined);
});
