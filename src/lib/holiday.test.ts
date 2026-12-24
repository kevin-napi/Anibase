import assert from "node:assert/strict";
import { test } from "node:test";
import { HEAD_SCRIPT, HOLIDAY_SCRIPT } from "./holiday.ts";

test("the site dresses up from 1 December to 1 January", () => {
  const holidayOn = (month: number, day: number) => {
    const dataset: { holiday?: string } = {};
    class Clock extends Date {
      constructor() {
        super(2026, month - 1, day, 12);
      }
    }
    new Function("Date", "document", HOLIDAY_SCRIPT)(Clock, {
      documentElement: { dataset },
    });
    return dataset.holiday;
  };
  for (const [month, day] of [
    [12, 1],
    [12, 25],
    [12, 31],
    [1, 1],
  ]) {
    assert.equal(holidayOn(month, day), "christmas", `${day}/${month}`);
  }
  for (const [month, day] of [
    [11, 30],
    [1, 2],
    [2, 1],
    [7, 1],
  ]) {
    assert.equal(holidayOn(month, day), undefined, `${day}/${month}`);
  }
});

test("the saved theme and the holiday both load, whatever happens to one", () => {
  const run = (getItem: () => string) => {
    const dataset: { theme?: string; holiday?: string } = {};
    class Clock extends Date {
      constructor() {
        super(2026, 11, 25, 12);
      }
    }
    new Function("Date", "document", "localStorage", HEAD_SCRIPT)(
      Clock,
      { documentElement: { dataset } },
      { getItem },
    );
    return dataset;
  };
  assert.deepEqual(
    run(() => "dark"),
    { theme: "dark", holiday: "christmas" },
  );
  const blocked = run(() => {
    throw new Error("Storage is blocked");
  });
  assert.deepEqual(blocked, { holiday: "christmas" });
});
