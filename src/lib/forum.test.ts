import assert from "node:assert/strict";
import { test } from "node:test";
import {
  BOARDS,
  excerpt,
  pageFrom,
  parsePoll,
  parsePost,
  parseTitle,
  postHref,
  searchWords,
  splitAtWords,
  timeAgo,
} from "./forum.ts";

const isError = (result: unknown) =>
  typeof result === "object" && result !== null && "error" in result;

test("boards have their own ids that fit in an address", () => {
  assert.equal(new Set(BOARDS.map(({ id }) => id)).size, BOARDS.length);
  for (const { id } of BOARDS) assert.match(id, /^[a-z-]+$/);
});

test("a post needs text or images", () => {
  const image = "A".repeat(22);
  assert.deepEqual(parsePost({ body: " hi ", images: [] }), {
    body: "hi",
    images: [],
  });
  assert.deepEqual(parsePost({ body: "", images: [image, image] }), {
    body: "",
    images: [image],
  });
  assert.ok(isError(parsePost({ body: " \n", images: [] })));
  assert.ok(isError(parsePost(null)));
  assert.ok(isError(parsePost({ body: "x", images: ["../etc"] })));
  assert.ok(isError(parsePost({ body: "x".repeat(10_001), images: [] })));
  const five = ["a", "b", "c", "d", "e"].map((c) => c.repeat(22));
  assert.ok(isError(parsePost({ body: "x", images: five })));
});

test("titles are one line of a sensible length", () => {
  assert.equal(parseTitle(" Best\nopening?  "), "Best opening?");
  assert.ok(isError(parseTitle("ab")));
  assert.ok(isError(parseTitle("x".repeat(121))));
});

test("a poll needs a question and different options", () => {
  assert.deepEqual(
    parsePoll({ question: "Sub or dub?", options: ["Sub", " Dub ", ""] }),
    { question: "Sub or dub?", options: ["Sub", "Dub"] },
  );
  assert.ok(isError(parsePoll({ question: "", options: ["a", "b"] })));
  assert.ok(isError(parsePoll({ question: "q", options: ["a", " "] })));
  assert.ok(isError(parsePoll({ question: "q", options: ["Sub", "sub"] })));
  assert.ok(isError(parsePoll({ question: "q", options: "abc" })));
  const eleven = Array.from({ length: 11 }, (_, i) => `${i}`);
  assert.ok(isError(parsePoll({ question: "q", options: eleven })));
});

test("addresses lead to the right page", () => {
  assert.equal(postHref(7, 90, 19), "/forum/topic/7#post-90");
  assert.equal(postHref(7, 91, 20), "/forum/topic/7?page=2#post-91");
  assert.equal(pageFrom("3", 2), 2);
  assert.equal(pageFrom("-1", 2), 1);
  assert.equal(pageFrom(undefined, 2), 1);
  assert.equal(pageFrom("x", 2), 1);
});

test("timeAgo", () => {
  const now = new Date("2026-12-22T12:00:00Z");
  const at = (time: string) => timeAgo(new Date(time), now);
  assert.equal(at("2026-12-22T11:59:30Z"), "just now");
  assert.equal(at("2026-12-22T11:59:00Z"), "1 minute ago");
  assert.equal(at("2026-12-22T09:30:00Z"), "2 hours ago");
  assert.equal(at("2026-12-19T12:00:00Z"), "3 days ago");
  assert.equal(at("2026-12-01T12:00:00Z"), "Dec 1, 2026");
});

test("titles and posts need something to see", () => {
  for (const blank of [
    "\u200d\u200d\u200d",
    "\u3164\u3164\u3164",
    "\u2800 ".repeat(3),
  ]) {
    assert.equal(typeof parseTitle(blank), "object");
    assert.ok("error" in parsePost({ body: blank, images: [] }));
  }
  assert.equal(parseTitle("👨‍👩‍👧 !?"), "👨‍👩‍👧 !?");
});

test("search words are cleaned up", () => {
  assert.deepEqual(searchWords("  Best  best GIRL "), ["best", "girl"]);
  assert.deepEqual(searchWords(["a"]), []);
  assert.equal(searchWords("a b c d e f g h").length, 6);
});

test("excerpts are about the words, and pieces show where they are", () => {
  const long = `${"before ".repeat(50)}needle ${"after ".repeat(50)}`;
  const part = excerpt(long, ["needle"]);
  assert.match(part, /^…before.*needle after.*…$/);
  assert.ok(part.length < 210);
  assert.equal(excerpt("short", ["x"]), "short");
  assert.deepEqual(splitAtWords("A (b) a", ["a", "(b"]), [
    "",
    "A",
    " ",
    "(b",
    ") ",
    "a",
    "",
  ]);
});
