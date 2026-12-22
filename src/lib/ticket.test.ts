import assert from "node:assert/strict";
import { test } from "node:test";
import { airingStub, premiereStub, sourceCredit } from "./ticket.ts";
import type { AnimePreview } from "./types";

const anime = (values: Partial<AnimePreview>) =>
  ({
    episodes: 12,
    nextAiringEpisode: null,
    startDate: { year: null, month: null, day: null },
    season: "WINTER",
    seasonYear: 2027,
    ...values,
  }) as AnimePreview;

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
