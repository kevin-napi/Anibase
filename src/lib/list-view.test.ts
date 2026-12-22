import assert from "node:assert/strict";
import { test } from "node:test";
import { listHref, pageNumbers, parseListView } from "./list-view.ts";

test("a list opens on what's being watched, a search on everything", () => {
  assert.deepEqual(parseListView({}), {
    kind: "anime",
    status: "watching",
    sort: "updated",
    q: "",
    page: 1,
  });
  assert.equal(parseListView({ q: " titan " }).status, "all");
  assert.equal(
    parseListView({ q: "titan", status: "paused" }).status,
    "paused",
  );
});

test("the section a form came from only counts without a search", () => {
  assert.equal(parseListView({ q: "", from: "paused" }).status, "paused");
  assert.equal(parseListView({ q: "titan", from: "paused" }).status, "all");
});

test("made-up values fall back", () => {
  assert.deepEqual(
    parseListView({ kind: "x", status: "x", sort: "x", q: ["a"], page: "-3" }),
    parseListView({}),
  );
});

test("an address leads back to the same view", () => {
  const view = parseListView({
    kind: "manga",
    status: "all",
    sort: "title",
    q: "a&b",
    page: "2",
  });
  const url = new URL(listHref(view), "http://localhost");
  assert.deepEqual(parseListView(Object.fromEntries(url.searchParams)), view);
  assert.equal(listHref(parseListView({})), "/list?status=watching");
});

test("page numbers skip the far ones", () => {
  assert.deepEqual(pageNumbers(5, 9), [1, 4, 5, 6, 9]);
  assert.deepEqual(pageNumbers(1, 2), [1, 2]);
});
