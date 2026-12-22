import assert from "node:assert/strict";
import { test } from "node:test";
import { isMediaId, normalizeEntry } from "./list.ts";

const entry = { status: "watching", score: 8, progress: 3 };

test("valid entries pass, with or without a score", () => {
  assert.deepEqual(normalizeEntry(entry, 12), entry);
  assert.equal(normalizeEntry({ ...entry, score: null }, 12)?.score, null);
});

test("progress is capped, and completing a show fills it in", () => {
  assert.equal(normalizeEntry({ ...entry, progress: 99 }, 12)?.progress, 12);
  assert.equal(normalizeEntry({ ...entry, progress: 99 }, null)?.progress, 99);
  assert.equal(
    normalizeEntry({ ...entry, status: "completed" }, 12)?.progress,
    12,
  );
  assert.equal(
    normalizeEntry({ ...entry, status: "completed" }, null)?.progress,
    3,
  );
});

test("invalid entries are rejected", () => {
  for (const bad of [
    null,
    "watching",
    { ...entry, status: "toString" },
    { ...entry, score: 0 },
    { ...entry, score: 11 },
    { ...entry, score: 7.5 },
    { ...entry, score: "8" },
    { ...entry, score: undefined },
    { ...entry, progress: -1 },
    { ...entry, progress: NaN },
  ]) {
    assert.equal(normalizeEntry(bad, 12), null);
  }
});

test("anime ids must be positive integers", () => {
  assert.ok(isMediaId(21));
  for (const bad of [0, -1, 1.5, "21", 1e9]) assert.ok(!isMediaId(bad));
});
