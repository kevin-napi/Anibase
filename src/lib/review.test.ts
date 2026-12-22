import assert from "node:assert/strict";
import { test } from "node:test";
import type { ListEntry } from "./list.ts";
import {
  canReview,
  MAX_REVIEW,
  MIN_REVIEW,
  parseReview,
  reviewerProgress,
} from "./review.ts";

const body = "x".repeat(MIN_REVIEW);

test("reviews are tidied", () => {
  assert.deepEqual(
    parseReview({ body: ` ${body}\r\n\n\n\nend\u202e `, hasSpoilers: true }),
    { body: `${body}\n\nend`, hasSpoilers: true },
  );
  assert.deepEqual(parseReview({ body, hasSpoilers: "yes" }), {
    body,
    hasSpoilers: false,
  });
});

test("reviews that are too short or too long are turned down", () => {
  for (const bad of [
    null,
    {},
    { body: body.slice(1) },
    { body: `${body.slice(1)}${" ".repeat(20)}` },
    { body: "x".repeat(MAX_REVIEW + 1) },
  ]) {
    assert.ok("error" in parseReview(bad));
  }
  assert.ok("body" in parseReview({ body: "x".repeat(MAX_REVIEW) }));
});

test("only people who have started can review", () => {
  const entry = (status: ListEntry["status"], progress: number) => ({
    status,
    progress,
    score: null,
  });
  assert.equal(canReview(null), false);
  assert.equal(canReview(entry("planning", 3)), false);
  assert.equal(canReview(entry("watching", 0)), false);
  assert.equal(canReview(entry("dropped", 1)), true);
  // Its length may be unknown, which leaves progress at 0.
  assert.equal(canReview(entry("completed", 0)), true);
});

test("a review says how far its writer got", () => {
  const entry = { status: "watching", progress: 3, score: 8 } as const;
  assert.equal(
    reviewerProgress("anime", entry, 12),
    "Watching, 3 of 12 episodes",
  );
  assert.equal(reviewerProgress("manga", entry, null), "Reading, 3 chapters");
  assert.equal(
    reviewerProgress("anime", { ...entry, status: "completed" }, 12),
    "Completed",
  );
});
