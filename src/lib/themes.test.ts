import assert from "node:assert/strict";
import { test } from "node:test";
import {
  findStop,
  featuredThemes,
  THEME_LINES,
  themeHref,
  themeOfTag,
  THEMES,
  withoutSpoilers,
} from "./themes.ts";

test("there are 20 to 30 themes, each listed once", () => {
  assert.ok(THEMES.length >= 20 && THEMES.length <= 30);
  for (const key of ["slug", "name", "tag"] as const) {
    assert.equal(new Set(THEMES.map((it) => it[key])).size, THEMES.length);
  }
  assert.equal(new Set(THEME_LINES.map((it) => it.tint)).size, 7);
  for (const { themes } of THEME_LINES) {
    // The map has room for these.
    assert.ok(themes.length === 4 || themes.length === 5);
  }
  for (const { slug } of THEMES) assert.match(slug, /^[a-z]+(-[a-z]+)*$/);
});

test("a theme knows its neighbors on the line", () => {
  const cooking = findStop("cooking");
  assert.equal(cooking?.previous, undefined);
  assert.equal(cooking?.next?.slug, "cozy");
  assert.equal(findStop("work")?.next, undefined);
  assert.equal(findStop("Food"), null);
  assert.equal(findStop("constructor"), null);
});

test("the browse pages show full rows of themes, from every line", () => {
  const themes = featuredThemes();
  // In rows of 2 on phones, 3 on tablets and 6 on computers.
  for (const columns of [2, 3, 6]) assert.equal(themes.length % columns, 0);
  assert.equal(new Set(themes.map(({ slug }) => slug)).size, themes.length);
  assert.equal(
    new Set(themes.map(({ tint }) => tint)).size,
    THEME_LINES.length,
  );
});

test("tags lead to their theme, if there is one", () => {
  assert.equal(themeOfTag({ name: "Food", rank: 75 })?.name, "Cooking");
  // The theme doesn't list titles that it barely fits.
  assert.equal(themeOfTag({ name: "Food", rank: 74 }), undefined);
  assert.equal(themeOfTag({ name: "Shounen", rank: 99 }), undefined);
  assert.equal(themeHref("manga", "cooking"), "/manga/themes/cooking");
  assert.equal(themeHref("anime", "work", 2), "/anime/themes/work?page=2");
});

test("titles whose tag is a spoiler aren't listed under it", () => {
  const tag = (name: string, isMediaSpoiler: boolean) => ({
    name,
    isMediaSpoiler,
  });
  const open = { id: 1, tags: [tag("Time Loop", false), tag("Gods", true)] };
  const secret = { id: 2, tags: [tag("Time Loop", true)] };
  assert.deepEqual(withoutSpoilers([open, secret], "Time Loop"), [open]);
});
