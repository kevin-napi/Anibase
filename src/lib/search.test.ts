import assert from "node:assert/strict";
import { test } from "node:test";
import { MAX_PAGE, parseFilters, searchHref } from "./search.ts";

test("valid params become filters", () => {
  assert.deepEqual(
    parseFilters({
      q: "  cowboy   bebop ",
      genre: "Sci-Fi",
      season: "SPRING",
      year: "1998",
      format: "TV",
      status: "FINISHED",
      sort: "score",
      page: "2",
    }),
    {
      q: "cowboy bebop",
      genre: "Sci-Fi",
      season: "SPRING",
      year: 1998,
      format: "TV",
      status: "FINISHED",
      sort: "score",
      page: 2,
    },
  );
});

test("invalid and empty params are dropped", () => {
  const filters = parseFilters({
    q: "",
    genre: "Hentai",
    season: "MONSOON",
    year: "12",
    format: "MANGA",
    sort: "constructor",
    page: "-1",
  });
  assert.equal(searchHref(filters), "/search");
  assert.equal(parseFilters({ page: String(MAX_PAGE + 1) }).page, 1);
  assert.equal(parseFilters({ genre: ["Drama", "Action"] }).genre, "Drama");
});

test("links keep filters, encode values and leave out defaults", () => {
  assert.equal(
    searchHref({ q: "a&b", genre: "Slice of Life", sort: "popular", page: 1 }),
    "/search?q=a%26b&genre=Slice+of+Life",
  );
  assert.equal(
    searchHref({ sort: "score", page: 3 }),
    "/search?sort=score&page=3",
  );
});

test("manga search has its own path and formats, and no seasons", () => {
  const filters = parseFilters(
    { format: "NOVEL", season: "FALL", genre: "Drama" },
    "manga",
  );
  assert.equal(filters.season, undefined);
  assert.equal(searchHref(filters, "manga"), "/manga?genre=Drama&format=NOVEL");
  assert.equal(parseFilters({ format: "TV" }, "manga").format, undefined);
});
