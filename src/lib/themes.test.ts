import assert from "node:assert/strict";
import { test } from "node:test";
import {
  findStop,
  featuredThemes,
  THEME_LINES,
  themeHref,
  tagHref,
  tagSlug,
  findFilter,
  themeOfTag,
  THEMES,
  toThemes,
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
  assert.equal(themeOfTag("Food")?.name, "Cooking");
  assert.equal(themeOfTag("Shounen"), undefined);
  assert.equal(tagHref("anime", "Food"), "/anime/themes/cooking");
  assert.equal(tagHref("manga", "Shounen"), "/manga/themes/shounen");
  assert.equal(tagSlug("Boys' Love"), "boys-love");
  assert.equal(tagSlug("LGBTQ+ Themes"), "lgbtq-themes");
  assert.equal(tagSlug("4-koma"), "4-koma");
  assert.equal(themeHref("manga", "cooking"), "/manga/themes/cooking");
  assert.equal(themeHref("anime", "work", 2), "/anime/themes/work?page=2");
  assert.equal(themeHref("anime", "work", 1, "k"), "/anime/themes/work?q=k");
  assert.equal(
    themeHref("anime", "work", 2, "K-ON! & co"),
    "/anime/themes/work?q=K-ON%21+%26+co&page=2",
  );
});

test("other tags have a page, but not those that give a story away", () => {
  const tag = (name: string, values = {}) => ({
    name,
    description: null,
    isAdult: false,
    isGeneralSpoiler: false,
    ...values,
  });
  assert.deepEqual(
    toThemes([
      tag("Elf", { description: "Has elves." }),
      tag("Food"),
      tag("Lewd", { isAdult: true }),
      tag("Twist", { isGeneralSpoiler: true }),
    ]),
    [{ slug: "elf", name: "Elf", about: "Has elves", tag: "Elf" }],
  );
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

test("a search finds our themes and AniList's other tags", () => {
  const others = [
    { slug: "shounen", name: "Shounen", tag: "Shounen", about: "" },
  ];
  assert.deepEqual(findFilter("cooking", others), { tag: "Food", fit: 75 });
  assert.deepEqual(findFilter("cooking", []), { tag: "Food", fit: 75 });
  assert.deepEqual(findFilter("shounen", others), { tag: "Shounen", fit: 60 });
  assert.equal(findFilter("shounen", []), null);
});
