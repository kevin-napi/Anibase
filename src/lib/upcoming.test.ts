import assert from "node:assert/strict";
import { test } from "node:test";
import type { ListEntry } from "./list.ts";
import {
  comingBack,
  comingSeasons,
  countdown,
  dateStub,
  upcomingTitle,
  toUpcoming,
  withoutSeason,
  type UpcomingAnime,
  type UpcomingMedia,
} from "./upcoming.ts";

const date = (
  year: number | null = null,
  month: number | null = null,
  day: number | null = null,
) => ({ year, month, day });

test("shows the four seasons after this one", () => {
  const fromFall = comingSeasons(new Date("2026-12-23"));
  assert.deepEqual(
    fromFall.map(({ season, year }) => `${season} ${year}`),
    ["WINTER 2027", "SPRING 2027", "SUMMER 2027", "FALL 2027"],
  );
  assert.equal(upcomingTitle(fromFall), "Coming in 2027");
  // Most of a season starts in its first weeks.
  assert.deepEqual(comingSeasons(new Date("2027-01-20")), fromFall);
  const fromWinter = comingSeasons(new Date("2027-02-10"));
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
  const now = { year: 2026, month: 12, day: 23 };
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
    [11, entry("dropped")],
    [2, entry("completed", 8)],
    [3, entry("watching")],
    [4, entry("dropped", 2)],
    [5, entry("planning")],
    [6, entry("completed", 10)],
    [106, entry("dropped")],
  ]);
  const anime = [1, 2, 3, 4, 5, 6, 7].map((id) =>
    sequel(100 + id, 10 + id, id),
  );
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

test("reads what AniList sends", () => {
  const media = (id: number, more: Partial<UpcomingMedia> = {}) =>
    ({
      id,
      season: null,
      popularity: id,
      studios: { nodes: [] },
      relations: { edges: [] },
      ...more,
    }) as unknown as UpcomingMedia;
  assert.deepEqual(
    withoutSeason([
      media(1),
      media(3),
      media(9, { season: "FALL" }),
      media(3),
      media(2, { popularity: null }),
    ]).map(({ id }) => id),
    [3, 1, 2],
  );
  const edge = (relationType: string, id: number) => ({
    relationType,
    node: { id },
  });
  const sequel = toUpcoming(
    media(1, {
      studios: { nodes: [{ name: "MAPPA" }] },
      relations: { edges: [edge("SIDE_STORY", 5), edge("PREQUEL", 6)] },
    }),
  );
  assert.deepEqual(sequel.prequels, [6]);
  assert.equal(sequel.studio, "MAPPA");
  assert.equal(toUpcoming(media(1)).studio, null);
  assert.equal(toUpcoming(media(1)).airingAt, null);
  const first = { nextAiringEpisode: { airingAt: 5, episode: 1 } };
  assert.equal(toUpcoming(media(1, first)).airingAt, 5);
});
