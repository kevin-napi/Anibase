import assert from "node:assert/strict";
import { test } from "node:test";
import type { ListEntry } from "./list.ts";
import {
  comingBack,
  comingSeasons,
  countdown,
  dateStub,
  upcomingTitle,
  type UpcomingAnime,
} from "./upcoming.ts";

const date = (
  year: number | null = null,
  month: number | null = null,
  day: number | null = null,
) => ({ year, month, day });

test("shows the four seasons after this one", () => {
  const fromFall = comingSeasons({ season: "FALL", year: 2026 });
  assert.deepEqual(
    fromFall.map(({ season, year }) => `${season} ${year}`),
    ["WINTER 2027", "SPRING 2027", "SUMMER 2027", "FALL 2027"],
  );
  assert.equal(upcomingTitle(fromFall), "Coming in 2027");
  const fromWinter = comingSeasons({ season: "WINTER", year: 2027 });
  assert.deepEqual(fromWinter.at(-1), { season: "WINTER", year: 2028 });
  assert.equal(upcomingTitle(fromWinter), "Coming up");
});

test("prints as much of the date as is known", () => {
  assert.deepEqual(dateStub(date(2027, 1, 10)), ["Jan", "10"]);
  assert.deepEqual(dateStub(date(2027, 7)), ["", "July"]);
  assert.deepEqual(dateStub(date(2027)), ["", "2027"]);
  assert.deepEqual(dateStub(date()), ["", "TBA"]);
});

test("counts down the days to an exact date", () => {
  const now = Date.parse("2026-12-23T23:30:00Z");
  assert.equal(countdown(date(2027, 1, 10), now), "In 18 days");
  assert.equal(countdown(date(2026, 12, 24), now), "Tomorrow");
  assert.equal(countdown(date(2026, 12, 23), now), "Today");
  assert.equal(countdown(date(2026, 12, 22), now), null);
  assert.equal(countdown(date(2027, 1), now), null);
});

test("finds sequels of what someone watched, best rated first", () => {
  const sequel = (id: number, ...prequels: number[]) =>
    ({ id, prequels }) as UpcomingAnime;
  const entry = (status: ListEntry["status"], score: number | null = null) => ({
    status,
    score,
    progress: 0,
  });
  const list = new Map([
    [1, entry("completed")],
    [2, entry("completed", 8)],
    [3, entry("watching")],
    [4, entry("dropped", 2)],
    [5, entry("planning")],
    [6, entry("completed", 10)],
    [106, entry("dropped")],
  ]);
  const anime = [1, 2, 3, 4, 5, 6, 7].map((id) => sequel(100 + id, id));
  assert.deepEqual(
    comingBack([...anime, sequel(108)], list).map(({ anime, reason }) => [
      anime.id,
      reason,
    ]),
    [
      [102, "You gave the last one an 8"],
      [101, "You finished the last one"],
      [103, "You're watching the last one"],
    ],
  );
});
