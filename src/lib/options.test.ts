import assert from "node:assert/strict";
import { test } from "node:test";
import { matchOptions } from "./options";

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
