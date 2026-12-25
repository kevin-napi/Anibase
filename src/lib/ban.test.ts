import assert from "node:assert/strict";
import { test } from "node:test";
import { banMessage, parseBan, parseMute } from "./ban.ts";

const now = new Date("2026-12-30T10:00:00Z");

test("bans end after their length, or never", () => {
  const until = (length: string) => {
    const ban = parseBan(length, "Spam", now);
    return "error" in ban ? ban.error : ban.until;
  };
  assert.deepEqual(until("day"), new Date("2026-12-31T10:00:00Z"));
  assert.deepEqual(until("month"), new Date("2027-01-29T10:00:00Z"));
  assert.equal(until("forever"), null);
});

test("bans need a real length and a reason", () => {
  for (const length of ["hour", "year", "toString", null, {}]) {
    assert.ok("error" in parseBan(length, "Spam", now));
  }
  for (const reason of ["", "  ", "x".repeat(201), undefined, {}]) {
    assert.ok("error" in parseBan("day", reason, now));
  }
});

test("mutes are an hour, a day or a week, and never for good", () => {
  const until = (length: string) => {
    const mute = parseMute(length, "Spam", now);
    return "error" in mute ? null : mute.until;
  };
  assert.deepEqual(until("hour"), new Date("2026-12-30T11:00:00Z"));
  assert.deepEqual(until("day"), new Date("2026-12-31T10:00:00Z"));
  assert.deepEqual(until("week"), new Date("2027-01-06T10:00:00Z"));
  for (const length of ["month", "forever", "", "toString"]) {
    assert.ok("error" in parseMute(length, "Spam", now), length);
  }
  assert.ok("error" in parseMute("day", " ", now));
});

test("the message says how long and why", () => {
  assert.equal(
    banMessage({ reason: "Spam", until: null, isMute: false }),
    "You're banned from posting for good. The reason: Spam",
  );
  assert.match(
    banMessage({ reason: "Spam", until: now, isMute: true }),
    /^You're muted until December 30, 2026 at 10:00.AM UTC/,
  );
});
