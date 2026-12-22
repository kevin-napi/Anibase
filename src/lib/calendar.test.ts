import assert from "node:assert/strict";
import { test } from "node:test";
import { scheduleRange, weekOf } from "./calendar.ts";
import type { Airing } from "./types";

const airing = (id: number, time: string) =>
  ({ id, airingAt: Date.parse(time) / 1000 }) as Airing;
const now = Date.parse("2026-12-22T23:30:00Z"); // A Tuesday.

test("episodes land on the viewer's own day", () => {
  const list = [
    airing(1, "2026-12-22T14:00:00Z"),
    airing(2, "2026-12-23T02:00:00Z"),
  ];
  const ids = (zone: string) =>
    weekOf(list, zone, now).map((day) => [
      day.key,
      day.airings.map((a) => a.id),
    ]);
  assert.deepEqual(ids("America/New_York")[0], ["2026-12-22", [1, 2]]);
  // Already the 23rd in Tokyo, where the first one aired just before midnight.
  assert.deepEqual(ids("Asia/Tokyo")[0], ["2026-12-23", [2]]);
});

test("a week is always seven different days, even when clocks change", () => {
  const week = weekOf(
    [],
    "America/New_York",
    Date.parse("2026-10-29T04:30:00Z"),
  );
  assert.equal(week.length, 7);
  assert.equal(week[0].weekday, "Today");
  assert.equal(week[6].key, "2026-11-04");
  assert.equal(weekOf([], "UTC", now)[1].weekday, "Wednesday");
});

test("the range covers every time zone's week", () => {
  const { from, to } = scheduleRange(new Date(now));
  assert.equal(from, Date.parse("2026-12-21T00:00:00Z") / 1000);
  assert.equal(to, Date.parse("2026-12-31T00:00:00Z") / 1000);
});
