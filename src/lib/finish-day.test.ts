import assert from "node:assert/strict";
import { test } from "node:test";
import { finishDay, localDay, parseDay, partialDay } from "./finish-day.ts";

const now = Date.parse("2026-12-31T20:00:00Z");

test("only real days that aren't in the future pass", () => {
  assert.equal(parseDay("2026-12-31", now), "2026-12-31");
  // It's tomorrow already in Japan.
  assert.equal(parseDay("2027-01-01", now), "2027-01-01");
  assert.equal(parseDay("2024-02-29", now), "2024-02-29");
  for (const bad of [
    "2027-01-02",
    "2026-02-29",
    "2026-13-01",
    "2026-00-10",
    "0000-00-00",
    "1800-01-01",
    "2026-1-1",
    "2026-01-01' or 1=1",
    "infinity",
    "",
    20260101,
    null,
    undefined,
    ["2026-01-01"],
  ]) {
    assert.equal(parseDay(bad, now), null, String(bad));
  }
});

test("finishing something now is today, wherever that is", () => {
  assert.equal(finishDay("2027-01-01", now), "2027-01-01");
  assert.equal(finishDay("2026-12-30", now), "2026-12-30");
  for (const other of ["2026-12-29", "2027-01-02", "2020-01-01", undefined]) {
    assert.equal(finishDay(other, now), "2026-12-31");
  }
  assert.equal(localDay(new Date(2026, 0, 5, 23, 59)), "2026-01-05");
});

test("a missing day becomes the first, a missing month nothing", () => {
  assert.equal(partialDay(2020, 5, 17, now), "2020-05-17");
  assert.equal(partialDay(2020, 5, null, now), "2020-05-01");
  assert.equal(partialDay(2020, 5, 0, now), "2020-05-01");
  assert.equal(partialDay(2020, null, 17, now), null);
  assert.equal(partialDay(null, 5, 17, now), null);
  assert.equal(partialDay(2030, 5, 17, now), null);
});
