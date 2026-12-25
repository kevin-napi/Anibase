import assert from "node:assert/strict";
import { test } from "node:test";
import { findStops } from "./browse-stops.ts";

const find = (text: string) =>
  findStops("anime", text).map(({ type, label }) => `${type}: ${label}`);

test("typing finds genres and themes, each at its own page", () => {
  assert.deepEqual(find("roma"), ["Genre: Romance"]);
  assert.deepEqual(find("SCIFI"), ["Genre: Sci-Fi"]);
  assert.deepEqual(find("music"), ["Genre: Music"]);
  // By AniList's name too.
  assert.deepEqual(find("iyashikei"), ["Theme: Cozy and calm"]);
  assert.equal(findStops("anime", "romance")[0].value, "/search?genre=Romance");
  assert.equal(
    findStops("manga", "slice of")[0].value,
    "/manga/search?genre=Slice+of+Life",
  );
  assert.equal(findStops("anime", "cook")[0].value, "/anime/themes/cooking");
  assert.equal(findStops("manga", "cook")[0].value, "/manga/themes/cooking");
});

test("genres go before themes that fit as well, and there are never many", () => {
  assert.deepEqual(find("d").slice(0, 2), [
    "Genre: Drama",
    "Theme: Delinquents",
  ]);
  assert.equal(find("s").length, 5);
});

test("nothing typed and nothing alike suggest nothing", () => {
  assert.deepEqual(find(""), []);
  assert.deepEqual(find("   "), []);
  assert.deepEqual(find("!?"), []);
  assert.deepEqual(find("naruto"), []);
});
