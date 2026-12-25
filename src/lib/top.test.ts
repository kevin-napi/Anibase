import assert from "node:assert/strict";
import { test } from "node:test";
import {
  parseTop,
  rankOf,
  TOP_LISTS,
  TOP_PAGE_SIZE,
  TOP_PAGES,
  topHref,
} from "./top.ts";

test("every list and page has an address that leads back to it", () => {
  for (const kind of ["anime", "manga"] as const) {
    const seen = new Set<string>();
    for (const { id } of TOP_LISTS[kind]) {
      for (let page = 1; page <= TOP_PAGES; page++) {
        const href = topHref(kind, id, page);
        seen.add(href);
        const { searchParams } = new URL(href, "https://x.test");
        const parsed = parseTop(kind, Object.fromEntries(searchParams));
        assert.deepEqual([parsed.list.id, parsed.page], [id, page]);
      }
    }
    assert.equal(seen.size, TOP_LISTS[kind].length * TOP_PAGES);
  }
  assert.equal(topHref("anime"), "/top");
  assert.equal(topHref("manga", "rated"), "/top/manga");
});

test("anything else in the address shows the first page or list", () => {
  for (const page of ["0", "5", "-1", "2.5", "02", "x", ["2", "3"]]) {
    assert.equal(parseTop("anime", { page }).page, 1);
  }
  // Manga aren't movies.
  for (const list of ["movies", "constructor", "", ["popular"]]) {
    assert.equal(parseTop("manga", { list }).list.id, "rated");
  }
});

test("ranks go on from page to page", () => {
  assert.equal(rankOf(1, 0), 1);
  assert.equal(rankOf(2, 0), 26);
  assert.equal(rankOf(TOP_PAGES, TOP_PAGE_SIZE - 1), 100);
});
