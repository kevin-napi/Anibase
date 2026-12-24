import assert from "node:assert/strict";
import { test } from "node:test";
import {
  isMediaId,
  isSameEntry,
  isUnreleased,
  mergeEntry,
  normalizeEntry,
  progressLabel,
  type ListEntry,
} from "./list.ts";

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

test("something that isn't out yet can only be planned", () => {
  assert.ok(isUnreleased({ status: "NOT_YET_RELEASED" }));
  for (const status of ["RELEASING", "FINISHED", "CANCELLED", null]) {
    assert.ok(!isUnreleased({ status }));
  }
  assert.deepEqual(
    normalizeEntry({ status: "completed", score: 10, progress: 12 }, 12, true),
    { status: "planning", score: null, progress: 0 },
  );
  assert.equal(normalizeEntry({ ...entry, score: 11 }, 12, true), null);
});

test("anime ids must be positive integers", () => {
  assert.ok(isMediaId(21));
  for (const bad of [0, -1, 1.5, "21", 1e9]) assert.ok(!isMediaId(bad));
});

test("a form takes over changes from elsewhere and keeps its own", () => {
  const before: ListEntry = { status: "watching", score: 8, progress: 3 };
  const saved: ListEntry = { status: "completed", score: null, progress: 4 };
  assert.deepEqual(mergeEntry(before, before, saved), saved);
  assert.deepEqual(mergeEntry(before, { ...before, score: 9 }, saved), {
    ...saved,
    score: 9,
  });
  const paused: ListEntry = { status: "paused", score: 8, progress: 5 };
  assert.deepEqual(mergeEntry(before, paused, saved), {
    ...paused,
    score: null,
  });
  // Saved by the form itself.
  assert.deepEqual(mergeEntry(before, paused, paused), paused);
});

test("entries are the same when all of their fields are", () => {
  const entry: ListEntry = { status: "watching", score: 8, progress: 3 };
  assert.ok(isSameEntry(entry, { ...entry }));
  assert.ok(!isSameEntry(entry, { ...entry, status: "paused" }));
  assert.ok(!isSameEntry(entry, { ...entry, score: null }));
  assert.ok(!isSameEntry(entry, { ...entry, progress: 4 }));
});

test("progress reads well at every length", () => {
  assert.equal(progressLabel("anime", 3, 12), "3 of 12 episodes");
  assert.equal(progressLabel("anime", 1, 12), "1 of 12 episodes");
  assert.equal(progressLabel("anime", 1, 1), "1 of 1 episode");
  assert.equal(progressLabel("manga", 1, null), "1 chapter");
  assert.equal(progressLabel("manga", 2, null), "2 chapters");
  assert.equal(progressLabel("anime", 0, 12), "not started");
});
