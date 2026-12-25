import assert from "node:assert/strict";
import { test } from "node:test";
import { matchOptions, titleRanker } from "./options";

const options = [
  "Any",
  "Drama",
  "Melodrama",
  "Sci-Fi",
  "Slice of Life",
  "Male lead",
  "Café",
].map((label) => ({ value: label, label }));
const find = (text: string) =>
  matchOptions(options, text).map((it) => it.label);

test("typing narrows the options, best first", () => {
  assert.deepEqual(find("dra"), ["Drama", "Melodrama"]);
  assert.deepEqual(find("l"), ["Slice of Life", "Male lead", "Melodrama"]);
  assert.deepEqual(find("SCIFI"), ["Sci-Fi"]);
  assert.deepEqual(find("sci fi"), ["Sci-Fi"]);
  assert.deepEqual(find("cafe"), ["Café"]);
  // Full-width, as Japanese keyboards type.
  assert.deepEqual(find("ｄｒａｍａ"), ["Drama", "Melodrama"]);
  assert.deepEqual(
    find("  "),
    options.map((it) => it.label),
  );
  assert.deepEqual(find("zzz"), []);
  assert.deepEqual(find("(.*"), []);
});

test("an exact name comes first, and other names count", () => {
  const themes = [
    { value: "schools", label: "School club" },
    { value: "cozy", label: "Cozy and calm", alias: "Iyashikei" },
    { value: "school", label: "School" },
  ];
  const values = (text: string) =>
    matchOptions(themes, text).map((it) => it.value);
  assert.deepEqual(values("school"), ["school", "schools"]);
  assert.deepEqual(values("iyashi"), ["cozy"]);
});

test("part of a title finds it", () => {
  const fits = (title: string, ...typed: string[]) =>
    typed.map((text) => titleRanker(text)([title]) !== null);
  const all = (count: number, value: boolean) => Array(count).fill(value);
  assert.deepEqual(
    fits("Cyberpunk: Edgerunners", "cyber", "PUNK", "edger", "edge cyber", "c"),
    all(5, true),
  );
  assert.deepEqual(
    fits("Re:ZERO -Starting Life-", "rezero", "re zero", "re:zero"),
    all(3, true),
  );
  assert.deepEqual(fits("Pokémon", "pokemon", "ポ"), [true, false]);
  assert.deepEqual(fits("孤独のグルメ", "独", "グルメ"), all(2, true));
  assert.deepEqual(
    fits("Please Don't Bully", "dont", "don’t bul", "bully ❤️"),
    all(3, true),
  );
  // Marks and vowels that make it another letter.
  assert.deepEqual(
    [
      fits("ハキダメ", "バキ"),
      fits("날개", "나"),
      fits("กินทามะ", "กน"),
    ].flat(),
    all(3, false),
  );
  assert.deepEqual(fits("Fairy Tail", "air", "airy"), [false, true]);
  const rank = titleRanker("Air");
  assert.deepEqual(
    [["Fly", "AIR!"], ["Airing"], ["In the air"], ["Fairy"], []].map(rank),
    [0, 1, 1, null, null],
  );
  assert.equal(titleRanker("punk")(["Cyberpunk"]), 2);
  assert.deepEqual(fits("Наруто", "нар", "у"), [true, false]);
  // Two letters in the middle of a word say too little.
  assert.deepEqual(
    fits("Cyberpunk: Edgerunners", "un", "cyber city", "", "  ", "!", "(.*"),
    all(6, false),
  );
});
