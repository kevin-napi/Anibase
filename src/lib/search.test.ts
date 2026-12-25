import assert from "node:assert/strict";
import { test } from "node:test";
import {
  findHref,
  isSearchable,
  MAX_PAGE,
  MAX_QUERY,
  OLD_SEARCHES,
  parseFilters,
  parseQuery,
  placeHref,
  PLACES,
  searchHref,
  sectionOrder,
} from "./search.ts";

test("valid params become filters", () => {
  assert.deepEqual(
    parseFilters({
      q: "  cowboy   bebop ",
      genre: "Sci-Fi",
      theme: "time-loops",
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
      theme: "time-loops",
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
    theme: "Time Loops!",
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
  assert.equal(
    searchHref(filters, "manga"),
    "/manga/search?genre=Drama&format=NOVEL",
  );
  assert.equal(parseFilters({ format: "TV" }, "manga").format, undefined);
});

test("every filter in an old manga address leads to the new one", () => {
  const all = Object.keys(parseFilters({}));
  assert.deepEqual(
    OLD_SEARCHES.map(({ has }) => has[0].key),
    all,
  );
  for (const { source, destination } of OLD_SEARCHES) {
    assert.equal(source, "/manga");
    assert.equal(destination, searchHref({}, "manga"));
  }
});

test("searching everything has its own address, and takes any query", () => {
  assert.equal(findHref(" re:zero & co "), "/find?q=re%3Azero+%26+co");
  assert.equal(findHref("a", "/manga/search"), "/manga/search?q=a");
  assert.equal(parseQuery("  one \n piece "), "one piece");
  assert.equal(parseQuery(["naruto", "bleach"]), "naruto");
  assert.equal(parseQuery("\0one\0piece"), "one piece");
  assert.equal(parseQuery(undefined), "");
  assert.equal(parseQuery([]), "");
  assert.equal(parseQuery("x".repeat(500)).length, MAX_QUERY);
  assert.ok(parseQuery("x".repeat(MAX_QUERY - 1) + "😀").isWellFormed());
});

test("someone's exact name puts them first, unless it's a title too", () => {
  const names = {
    anime: ["Naruto", "Naruto: Shippuden"],
    manga: ["Naruto"],
    characters: ["Naruto Uzumaki", "Naruto"],
    voices: ["Junko Takeuchi", "Yuuki Kaji"],
    companies: ["Studio Pierrot"],
  };
  const usual = ["anime", "manga", "characters", "voices", "companies"];
  assert.deepEqual(sectionOrder("naruto", names), usual);
  assert.deepEqual(sectionOrder("nar", names), usual);
  assert.equal(sectionOrder("uzumaki  naruto", names)[0], "characters");
  assert.equal(sectionOrder("yuki kaji", names)[0], "voices");
  assert.deepEqual(sectionOrder("JUNKO TAKEUCHI", names), [
    "voices",
    "anime",
    "manga",
    "characters",
    "companies",
  ]);
  assert.equal(sectionOrder("studio pierrot", names)[0], "companies");
});

test("names match exactly, however their long vowels are written", () => {
  const names = {
    anime: ["Haikyu!!"],
    manga: ["Nana"],
    characters: ["Shouyou Hinata", "Nana"],
    voices: ["Oosaka Ryouta", "Yuuki Kaji"],
    companies: [],
  };
  assert.equal(sectionOrder("hinata shoyo", names)[0], "characters");
  assert.equal(sectionOrder("ryota osaka", names)[0], "voices");
  assert.equal(sectionOrder("nana", names)[0], "manga");
  assert.equal(sectionOrder("yuuki", names)[0], "anime");
});

test("every place to search has a page", () => {
  assert.deepEqual(
    PLACES.map(({ id, path }) => [id, path]),
    [
      ["anime", "/search"],
      ["manga", "/manga/search"],
      ["characters", "/characters"],
      ["voices", "/voice-actors"],
      ["companies", "/companies"],
      ["forum", "/forum/search"],
      ["users", "/users"],
    ],
  );
});

test("without a search, places lead to a look around", () => {
  const [forum, users] = ["forum", "users"].map(
    (id) => PLACES.find((place) => place.id === id)!,
  );
  assert.equal(placeHref(forum, " "), "/forum");
  assert.equal(placeHref(forum, "op"), "/forum/search?q=op");
  const [anime, manga] = PLACES;
  assert.equal(placeHref(anime, ""), "/anime");
  assert.equal(placeHref(anime, "op"), "/search?q=op");
  assert.equal(placeHref(manga, ""), "/manga");
  assert.equal(placeHref(manga, "op"), "/manga/search?q=op");
  assert.equal(placeHref(users, ""), "/users");
  assert.equal(placeHref(users, "@ann"), "/users?q=%40ann");
});

test("one letter is too little to find someone, one kanji isn't", () => {
  assert.deepEqual(["", "a", "@", "@a"].filter(isSearchable), []);
  assert.deepEqual(["ab", "@ab", "空"].filter(isSearchable).length, 3);
});
