import assert from "node:assert/strict";
import { setImmediate } from "node:timers/promises";
import { test } from "node:test";
import { loadAll, toParts } from "./parts.ts";

/** Ids spread like those of a real list. */
const ids = Array.from({ length: 1_000 }, (_, i) => i * 173 + (i % 7));

test("parts hold every id once, and never too many", () => {
  assert.deepEqual(toParts([], 50), []);
  assert.deepEqual(toParts([3, 1, 2], 50).flat(), [1, 2, 3]);
  const parts = toParts(ids.toReversed(), 50);
  assert.deepEqual(parts.flat(), ids);
  assert.ok(parts.every(({ length }) => length > 0 && length <= 50));
  // Smaller parts are more requests.
  assert.ok(parts.length <= 30, String(parts.length));
});

test("a change to a list leaves most parts as they were", () => {
  const before = new Set(toParts(ids, 50).map(String));
  const fresh = (changed: number[]) =>
    toParts(changed, 50).filter((part) => !before.has(String(part))).length;
  const added = ids.slice(0, 200).map((id) => fresh([...ids, id + 20]));
  const removed = ids.slice(0, 200).map((_, i) => fresh(ids.toSpliced(i, 1)));
  const average = (counts: number[]) =>
    counts.reduce((sum, count) => sum + count, 0) / counts.length;
  assert.ok(average(added) < 5, String(average(added)));
  assert.ok(average(removed) < 5, String(average(removed)));
});

test("loading goes a few at a time and stops at a failure", async () => {
  let running = 0;
  let most = 0;
  const done: number[] = [];
  const load = async (item: number) => {
    most = Math.max(most, ++running);
    if (item === 4) {
      running--;
      throw new Error("down");
    }
    await setImmediate();
    running--;
    done.push(item);
    return item * 2;
  };
  assert.deepEqual(await loadAll([1, 2, 3], load, 2), [2, 4, 6]);
  assert.equal(most, 2);
  done.length = 0;
  await assert.rejects(loadAll([1, 2, 3, 4, 5, 6, 7, 8], load, 3), /down/);
  // 5 and 6 were on their way with 4.
  assert.deepEqual(done, [1, 2, 3, 5, 6]);
});
