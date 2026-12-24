import assert from "node:assert/strict";
import { test } from "node:test";
import {
  airingStub,
  communityStub,
  detailStub,
  favouritesStub,
  premiereStub,
  seasonStub,
  sourceCredit,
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

test("a season's anime show their premiere until they start", () => {
  const show = {
    nextAiringEpisode: { episode: 1, airingAt: 27 * 3600 },
    startDate: { year: 2027, month: 1, day: 10 },
  };
  const stub = (status: string) => seasonStub(anime({ ...show, status }), 0);
  assert.deepEqual(stub("NOT_YET_RELEASED"), {
    top: "January",
    main: "10",
    bottom: "2027",
  });
  assert.equal(stub("RELEASING").bottom, "in 1d 3h");
});

test("airing stubs show the next episode and countdown", () => {
  const next = { episode: 5, airingAt: 27 * 3600 };
  assert.deepEqual(airingStub(anime({ nextAiringEpisode: next }), 0), {
    top: "Episode",
    main: "5",
    bottom: "in 1d 3h",
  });
  const last = { ...next, episode: 12 };
  assert.equal(airingStub(anime({ nextAiringEpisode: last }), 0).top, "Finale");
  const late = airingStub(anime({ nextAiringEpisode: next }), 28 * 3600_000);
  assert.equal(late.bottom, "out now");
  assert.equal(airingStub(anime({})).main, "TBA");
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

test("source credits read naturally and skip unknown sources", () => {
  assert.equal(sourceCredit("LIGHT_NOVEL"), "from a light novel");
  assert.equal(sourceCredit("ORIGINAL"), "original story");
  assert.equal(sourceCredit("OTHER"), null);
  assert.equal(sourceCredit(null), null);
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
    ["AniList score", "70%", "Releasing"],
  );
  assert.deepEqual(stub({ status: "FINISHED", averageScore: 86 }), [
    "AniList score",
    "86%",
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
