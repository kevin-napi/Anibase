import assert from "node:assert/strict";
import { test } from "node:test";
import { Allowance } from "./allowance.ts";

const told = (left: number) =>
  new Headers({ "x-ratelimit-remaining": String(left) });
const T = 1_000_000;

test("what can wait leaves some for opening pages", () => {
  const allowance = new Allowance();
  assert.equal(allowance.wait(5, true, T), 0); // Nothing known yet.
  allowance.update(told(15), T);
  assert.equal(allowance.wait(5, true, T), 0);
  allowance.spend(5);
  assert.equal(allowance.wait(1, true, T), 60);
  assert.equal(allowance.wait(1, true, T + 45_000), 15);
  assert.equal(allowance.wait(1, false, T), 0);
  // It's full again a minute after the last answer.
  assert.equal(allowance.wait(5, true, T + 60_000), 0);
});

test("everything waits after being refused", () => {
  const allowance = new Allowance();
  allowance.pause(30, T);
  allowance.pause(10, T); // Doesn't make it shorter.
  assert.equal(allowance.wait(1, false, T), 30);
  assert.equal(allowance.wait(1, true, T + 29_500), 1);
  assert.equal(allowance.wait(1, false, T + 30_000), 0);
});

test("an answer without the header changes nothing", () => {
  const allowance = new Allowance();
  allowance.update(told(5), T);
  allowance.update(new Headers(), T + 1000);
  assert.equal(allowance.wait(1, true, T + 1000), 59);
});
