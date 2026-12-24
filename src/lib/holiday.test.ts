import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { HEAD_SCRIPT, HOLIDAYS, HOLIDAY_SCRIPT } from "./holiday.ts";

/** What the script sets on a day, given as its month and day. */
function holidayOn([month, day]: readonly [number, number]) {
  const dataset: { holiday?: string } = {};
  class Clock extends Date {
    constructor() {
      super(2027, month - 1, day, 12);
    }
  }
  new Function("Date", "document", HOLIDAY_SCRIPT)(Clock, {
    documentElement: { dataset },
  });
  return dataset.holiday;
}

test("each holiday starts and ends on the right day", () => {
  const days = [
    [[1, 3], "newyear"],
    [[1, 4], undefined],
    [[2, 6], undefined],
    [[2, 7], "valentine"],
    [[2, 14], "valentine"],
    [[2, 15], undefined],
    [[3, 19], undefined],
    [[3, 20], "sakura"],
    [[4, 1], "sakura"],
    [[4, 10], "sakura"],
    [[4, 11], undefined],
    [[6, 30], undefined],
    [[7, 1], "tanabata"],
    [[7, 7], "tanabata"],
    [[7, 8], undefined],
    [[10, 17], undefined],
    [[10, 18], "halloween"],
    [[10, 31], "halloween"],
    [[11, 1], undefined],
    [[11, 30], undefined],
    [[12, 1], "christmas"],
    [[12, 25], "christmas"],
    [[12, 30], "christmas"],
    [[12, 31], "newyear"],
    [[1, 1], "newyear"],
  ] as const;
  for (const [day, holiday] of days) {
    assert.equal(holidayOn(day), holiday, day.join("/"));
  }
});

test("every holiday has its look in globals.css", async () => {
  const css = await readFile("src/app/globals.css", "utf8");
  for (const { id } of HOLIDAYS) {
    assert.match(
      css,
      new RegExp(`@custom-variant \\w+ \\(:root\\[data-holiday="${id}"`),
    );
    if (id === "christmas") continue; // It's in components/holidays.tsx.
    const [, look = ""] = css.split(`:root[data-holiday="${id}"] {`);
    for (const part of ["--garland", "--falling", "--town"]) {
      assert.ok(look.split("}")[0].includes(`${part}: url(`), `${id} ${part}`);
    }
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
