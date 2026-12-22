import assert from "node:assert/strict";
import { test } from "node:test";
import {
  insertLink,
  toggleLines,
  toggleMark,
  type Edit,
} from "./post-editor.ts";

/** Runs an edit on text whose selection is between [ and ], and shows both. */
function edit(
  marked: string,
  change: (text: string, start: number, end: number) => Edit,
): string {
  const start = marked.indexOf("«");
  const end = marked.indexOf("»") - 1;
  const text = marked.replace(/[«»]/g, "");
  const { from, to, insert, selection } = change(text, start, end);
  const next = text.slice(0, from) + insert + text.slice(to);
  const [first, last] = selection;
  return `${next.slice(0, first)}«${next.slice(first, last)}»${next.slice(last)}`;
}

const mark = (value: string) => (text: string, start: number, end: number) =>
  toggleMark(text, start, end, value);
const lines =
  (style: Parameters<typeof toggleLines>[3]) =>
  (text: string, start: number, end: number) =>
    toggleLines(text, start, end, style);

test("marks go on and come off again", () => {
  for (const value of ["**", "*", "__", "~~", "||"]) {
    const on = edit("a «b» c", mark(value));
    assert.equal(on, `a ${value}«b»${value} c`);
    assert.equal(edit(on, mark(value)), "a «b» c");
    assert.equal(edit(`a «${value}b${value}» c`, mark(value)), "a «b» c");
  }
  assert.equal(edit("a «»", mark("**")), "a **«»**");
  assert.equal(edit("a **«»**", mark("**")), "a «»");
});

test("bold and italic don't mix each other up", () => {
  assert.equal(edit("**«a»**", mark("*")), "***«a»***");
  assert.equal(edit("***«a»***", mark("*")), "**«a»**");
  assert.equal(edit("***«a»***", mark("**")), "*«a»*");
});

test("spaces and list marks stay outside", () => {
  assert.equal(edit("«a »b", mark("**")), "**«a»** b");
  assert.equal(edit("«- a»", mark("**")), "- **«a»**");
  assert.equal(edit("«- a\n\n2. b»\nc", mark("*")), "«- *a*\n\n2. *b*»\nc");
});

test("lines become lists, quotes and headings, and stop being them", () => {
  assert.equal(edit("x\na«»", lines("bullets")), "x\n- a«»");
  assert.equal(edit("«a\nb\n»c", lines("numbers")), "«1. a\n2. b»\nc");
  assert.equal(edit("«1. a\n2. b»", lines("bullets")), "«- a\n- b»");
  assert.equal(edit("«- a\n- b»", lines("bullets")), "«a\nb»");
  assert.equal(edit("«- a»", lines("quote")), "«> - a»");
  assert.equal(edit("«»", lines("heading")), "## «»");
});

test("links are ready for their address or their label", () => {
  assert.equal(edit("«a»", insertLink), "[a](«https://»)");
  assert.equal(
    edit("«https://a.example»", insertLink),
    "[«link»](https://a.example)",
  );
});

test("pressing twice on several lines gives back what was there", () => {
  for (const value of ["**", "*", "__", "~~", "||"]) {
    for (const text of [
      "«a\nb»",
      "«- a\n- b»",
      "«> a\n> b»",
      "«- a»",
      "«b\n a»",
    ]) {
      const twice = edit(edit(text, mark(value)), mark(value));
      assert.equal(twice.replace(/[«»]/g, ""), text.replace(/[«»]/g, ""));
    }
  }
  assert.equal(edit("«**a**\nb»", mark("**")), "«**a**\n**b**»");
});

test("a line that's partly marked becomes marked as a whole", () => {
  assert.equal(edit("«**a** x **b**»", mark("**")), "**«a x b»**");
  assert.equal(edit("«5 * 3»", mark("*")), "*«5 * 3»*");
});

test("list buttons keep quotes, and don't touch other lines", () => {
  assert.equal(edit("«> a\n> b»", lines("bullets")), "«> - a\n> - b»");
  assert.equal(edit("«> - a\n> - b»", lines("bullets")), "«> a\n> b»");
  assert.equal(edit("«»\nabc", lines("bullets")), "- «»\nabc");
});
