import assert from "node:assert/strict";
import { test } from "node:test";
import {
  firstSection,
  listHref,
  pageNumbers,
  parseListView,
  parseLook,
} from "./list-view.ts";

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

test("without a choice, a list opens where there's something", () => {
  assert.equal(firstSection({ planning: 1, dropped: 2 }), "planning");
  assert.equal(firstSection({ watching: 1, completed: 9 }), "watching");
  assert.equal(firstSection({ watching: 0 }), "watching");
  const view = parseListView({});
  assert.equal(listHref({ ...view, status: undefined }), "/list");
  assert.equal(
    listHref({ ...view, kind: "manga", status: undefined }),
    "/list?kind=manga",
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

test("someone else's list keeps its own address", () => {
  const view = parseListView({ status: "all", sort: "highest" });
  assert.equal(
    listHref(view, "/u/ann/list"),
    "/u/ann/list?status=all&sort=highest",
  );
  assert.equal(
    listHref(
      { ...parseListView({}), kind: "manga", status: undefined },
      "/u/ann/list",
    ),
    "/u/ann/list?kind=manga",
  );
});

test("a list shows covers unless someone chose the table", () => {
  assert.equal(parseLook("table"), "table");
  for (const value of [undefined, "", "x", ["table"]]) {
    assert.equal(parseLook(value), "covers");
  }
});

test("page numbers skip the far ones", () => {
  assert.deepEqual(pageNumbers(5, 9), [1, 4, 5, 6, 9]);
  assert.deepEqual(pageNumbers(1, 2), [1, 2]);
});
