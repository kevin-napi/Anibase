import assert from "node:assert/strict";
import { test } from "node:test";
import { dayOf, premieresAt, usableTimeZone } from "./premiere.ts";

test("only a first episode's time is when something premieres", () => {
  const at = (episode: number, format: string | null = "TV") =>
    premieresAt({ format, nextAiringEpisode: { airingAt: 9, episode } });
  assert.equal(at(1), 9);
  assert.equal(at(1, null), 9);
  assert.equal(at(2), null);
  assert.equal(at(1, "MOVIE"), null);
  assert.equal(at(1, "OVA"), null);
  assert.equal(premieresAt({ format: "TV", nextAiringEpisode: null }), null);
});

test("midnight in Japan is the day before in America", () => {
  const time = new Date("2027-01-01T00:00:00+09:00");
  const day = (zone: string) => Object.values(dayOf(time, zone));
  assert.deepEqual(day("Asia/Tokyo"), [2027, 1, 1]);
  assert.deepEqual(day("America/New_York"), [2026, 12, 31]);
});

test("a time zone that browsers can't use becomes UTC", () => {
  assert.equal(usableTimeZone("Asia/Tokyo"), "Asia/Tokyo");
  assert.equal(usableTimeZone("Etc/Unknown"), "UTC");
});
