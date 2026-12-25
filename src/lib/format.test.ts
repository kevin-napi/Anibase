import assert from "node:assert/strict";
import { test } from "node:test";
import {
  currentSeason,
  displayTitle,
  findHomeSeason,
  homeSeasons,
  humanize,
  initial,
  nextSeason,
  outOfTen,
  plainDescription,
  seasonName,
  timeUntil,
} from "./format.ts";

test("seasons follow calendar quarters and roll over the year", () => {
  assert.deepEqual(currentSeason(new Date("2026-03-31T23:59:59Z")), {
    season: "WINTER",
    year: 2026,
  });
  const fall = currentSeason(new Date("2026-12-22T00:00:00Z"));
  assert.deepEqual(fall, { season: "FALL", year: 2026 });
  assert.deepEqual(nextSeason(fall), { season: "WINTER", year: 2027 });
});

test("titles fall back from English to romaji", () => {
  assert.equal(displayTitle({ english: null, romaji: "Mushishi" }), "Mushishi");
  assert.equal(displayTitle({ english: null, romaji: null }), "Untitled");
});

test("enum values become readable", () => {
  assert.equal(humanize("NOT_YET_RELEASED"), "Not yet released");
  assert.equal(humanize("TV_SHORT"), "TV short");
});

test("scores are out of 10", () => {
  assert.deepEqual([65, 70, 7, 100].map(outOfTen), ["6.5", "7.0", "0.7", "10"]);
});

test("descriptions lose markup, entities and spoilers", () => {
  assert.equal(
    plainDescription("A <i>quiet</i> tale.<br><br>\n~!He dies.!~Tom &amp; Jo"),
    "A quiet tale.\n\nTom & Jo",
  );
  assert.equal(plainDescription(null), "");
});

test("timeUntil picks units and hides past times", () => {
  assert.equal(timeUntil(90, 0), "2m");
  assert.equal(timeUntil(3 * 3600 + 600, 0), "3h 10m");
  assert.equal(timeUntil(49 * 3600, 0), "2d 1h");
  assert.equal(timeUntil(0, 1000), null);
});

test("descriptions lose Markdown and spoilers", () => {
  assert.equal(
    plainDescription(
      "__Height:__ 176cm\n\n**Known** for [Bebop](https://x.test/a_b). ~!He dies.!~",
    ),
    "Height: 176cm\n\nKnown for Bebop.",
  );
});

test("initials keep emoji whole", () => {
  assert.equal(initial("ann"), "A");
  assert.equal(initial("🍜 Ramen"), "🍜");
  assert.equal(initial(""), "");
});

test("the home page has a year of seasons and the next one", () => {
  assert.deepEqual(
    homeSeasons({ season: "FALL", year: 2026 }).map(seasonName),
    ["Winter 2026", "Spring 2026", "Summer 2026", "Fall 2026", "Winter 2027"],
  );
});

test("only the home page's seasons can be loaded, also from an open tab", () => {
  const find = (name: string, date: string) =>
    findHomeSeason(name, new Date(date)) !== undefined;
  assert.ok(find("Winter 2027", "2026-12-31"));
  assert.ok(!find("Spring 2027", "2026-12-31"));
  assert.ok(find("Spring 2027", "2027-01-01"));
  // It was the first button until yesterday.
  assert.ok(find("Winter 2026", "2027-01-01"));
  assert.ok(!find("Winter 2026", "2027-02-10"));
  assert.ok(!find("__proto__", "2027-01-01"));
});
