import assert from "node:assert/strict";
import { test } from "node:test";
import { isFriendAction, similarity, verdict } from "./friends.ts";

test("similarity goes from nothing shared to the same list", () => {
  const at = (
    yours: number,
    theirs: number,
    shared: number,
    agreement = shared,
  ) => similarity({ yours, theirs, shared, agreement });
  assert.equal(at(10, 10, 10), 100);
  assert.equal(at(10, 10, 0), 0);
  assert.equal(at(10, 10, 5), 50);
  // 20 / sqrt(20 * 180) = 20 / 60
  assert.equal(at(20, 180, 20), 33);
  // The same anime, but rated differently.
  assert.equal(at(10, 10, 10, 6), 60);
  assert.equal(at(10, 10, 10, 9.99), 99);
  // Opposite ratings still share something.
  assert.equal(at(10, 10, 10, 0), 1);
  assert.equal(at(1000, 1000, 1), 1);
});

test("similarity needs a few watched anime from both", () => {
  assert.equal(
    similarity({ yours: 4, theirs: 200, shared: 4, agreement: 4 }),
    null,
  );
  assert.equal(
    similarity({ yours: 200, theirs: 0, shared: 0, agreement: 0 }),
    null,
  );
});

test("every percentage has a verdict", () => {
  for (let percent = 0; percent <= 100; percent++) assert.ok(verdict(percent));
  assert.equal(verdict(0), "Nothing in common yet");
  assert.equal(verdict(100), "Taste twins");
});

test("only real friend actions pass, and only as text", () => {
  assert.ok(isFriendAction("request"));
  for (const value of [["request"], ["accept"], "toString", "", null, {}]) {
    assert.equal(isFriendAction(value), false);
  }
});
