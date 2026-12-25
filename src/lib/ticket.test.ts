import assert from "node:assert/strict";
import { test } from "node:test";
import { shortDate } from "./format.ts";
import {
  communityStub,
  detailStub,
  favouritesStub,
  nextDate,
  premiereStub,
  sourceName,
} from "./ticket.ts";
import type { MediaDetail, AnimePreview } from "./types";

const anime = (values: Partial<AnimePreview>) =>
  ({
    episodes: 12,
    nextAiringEpisode: null,
    startDate: { year: null, month: null, day: null },
    season: "WINTER",
    seasonYear: 2027,
    ...values,
  }) as AnimePreview;

test("tickets show the premiere until a show starts", () => {
  const day = (year: number | null, month: number | null, day: number | null) =>
    Object.values(
      nextDate(
        anime({
          status: "NOT_YET_RELEASED",
          startDate: { year, month, day },
        }),
        0,
      ),
    );
  assert.deepEqual(day(2027, 1, 9), ["Premieres", "Sat, Jan 9"]);
  assert.deepEqual(day(2027, 1, null), ["Premieres", "Jan 2027"]);
  assert.deepEqual(day(2027, null, null), ["Premieres", "Winter 2027"]);
  const unknown = anime({ status: "NOT_YET_RELEASED", season: null });
  assert.equal(nextDate(unknown).day, "TBA");
  const first = anime({
    status: "NOT_YET_RELEASED",
    nextAiringEpisode: { episode: 1, airingAt: 3600 },
    startDate: { year: 2027, month: 1, day: 9 },
  });
  assert.deepEqual(Object.values(nextDate(first, 0)), ["Premieres", 3600]);
  assert.equal(nextDate(first, 3600_000).day, "Out now");
});

test("tickets show when the next episode airs", () => {
  const next = { episode: 5, airingAt: 27 * 3600 };
  const date = (values: Partial<AnimePreview>, now = 0) =>
    Object.values(nextDate(anime({ status: "RELEASING", ...values }), now));
  const airs = { nextAiringEpisode: next };
  assert.deepEqual(date(airs), ["Episode 5", next.airingAt]);
  assert.deepEqual(date(airs, 28 * 3600_000), ["Episode 5", "Out now"]);
  assert.equal(date({ ...airs, episodes: 5 })[0], "Finale, ep. 5");
  assert.deepEqual(date({}), ["Next episode", "TBA"]);
});

test("tickets of finished shows say how much there is to watch", () => {
  const date = (values: Partial<AnimePreview>) =>
    Object.values(nextDate(anime({ status: "FINISHED", ...values })));
  assert.deepEqual(date({ format: "TV" }), ["12 episodes", "Finished"]);
  const film = { episodes: 1, format: "MOVIE" };
  assert.deepEqual(date(film), ["Movie", "Finished"]);
  assert.deepEqual(date({ episodes: null, format: null }), [
    "Anime",
    "Finished",
  ]);
});

test("short dates follow the time zone", () => {
  const date = new Date("2026-12-26T02:00:00Z");
  assert.equal(shortDate(date, "UTC"), "Sat, Dec 26");
  assert.equal(shortDate(date, "America/New_York"), "Fri, Dec 25");
});

test("premiere stubs are as precise as the known date", () => {
  const stub = (
    year: number | null,
    month: number | null,
    day: number | null,
  ) => Object.values(premiereStub(anime({ startDate: { year, month, day } })));
  assert.deepEqual(stub(2027, 1, 9), ["January", "9", "2027"]);
  assert.deepEqual(stub(2027, 1, null), ["Premieres", "Jan", "2027"]);
  assert.deepEqual(stub(2027, null, null), ["Premieres", "TBA", "Winter 2027"]);
});

test("source names skip unknown sources", () => {
  assert.equal(sourceName("LIGHT_NOVEL"), "Light novel");
  assert.equal(sourceName("OTHER"), null);
  assert.equal(sourceName(null), null);
});

test("an anime page's stub fits where the show is in its run", () => {
  const stub = (values: Partial<MediaDetail>) =>
    Object.values(detailStub({ ...anime({}), ...values } as MediaDetail));
  const next = { episode: 1, airingAt: 3600 };
  assert.deepEqual(
    stub({
      status: "NOT_YET_RELEASED",
      nextAiringEpisode: next,
      startDate: { year: 2027, month: 1, day: 9 },
    }),
    ["January", "9", "2027"],
  );
  // Its page counts down to the next episode elsewhere.
  assert.deepEqual(
    stub({ status: "RELEASING", nextAiringEpisode: next, averageScore: 70 }),
    ["AniList score", "7.0", "Releasing"],
  );
  assert.deepEqual(stub({ status: "FINISHED", averageScore: 86 }), [
    "AniList score",
    "8.6",
    "Finished",
  ]);
  assert.equal(stub({ status: "FINISHED", averageScore: null })[1], "?");
});

test("rating stubs", () => {
  assert.deepEqual(Object.values(communityStub({ average: 7.5, ratings: 2 })), [
    "Anistub score",
    "7.5",
    "2 ratings",
  ]);
  assert.equal(communityStub({ average: 9, ratings: 1 }).bottom, "1 rating");
  assert.equal(communityStub(null).main, "?");
  assert.equal(favouritesStub(14655).main, "14.7K");
});
