import assert from "node:assert/strict";
import { test } from "node:test";
import { Allowance } from "./allowance.ts";

const told = (left: number) =>
  new Headers({ "x-ratelimit-remaining": String(left) });
const T = 1_000_000;

test("what can wait leaves some for opening pages", () => {
  const allowance = new Allowance();
  assert.equal(allowance.wait(5, "some", T), 0); // Nothing known yet.
  allowance.update(told(15), T);
  assert.equal(allowance.wait(5, "some", T), 0);
  allowance.spend(5, T);
  assert.equal(allowance.wait(1, "some", T), 60);
  assert.equal(allowance.wait(1, "some", T + 45_000), 15);
  assert.equal(allowance.wait(1, "none", T), 0);
  // It's full again a minute after the first answer.
  assert.equal(allowance.wait(5, "some", T + 60_000), 0);
  // What nobody waits for leaves some for searches as well.
  allowance.update(told(24), T + 60_000);
  assert.equal(allowance.wait(4, "most", T + 60_000), 0);
  allowance.spend(4, T + 60_000);
  assert.equal(allowance.wait(4, "most", T + 60_000), 60);
  assert.equal(allowance.wait(5, "some", T + 60_000), 0);
});

test("many at once can't use up the reserve", () => {
  const allowance = new Allowance();
  const send = (now: number) => {
    if (allowance.wait(5, "some", now) > 0) return false;
    allowance.spend(5, now);
    return true;
  };
  const sendTen = (now: number) =>
    Array.from({ length: 10 }, () => send(now)).filter(Boolean).length;
  assert.equal(sendTen(T), 4);
  // An older answer that arrives last doesn't give anything back.
  allowance.update(told(10), T + 500);
  allowance.update(told(25), T + 600);
  assert.equal(send(T + 700), false);
  assert.equal(send(T + 60_400), false);
  // The next minute has the same limit, also before its first answer.
  assert.equal(sendTen(T + 60_500), 4);
});

test("everything waits after being refused", () => {
  const allowance = new Allowance();
  allowance.pause(30, T);
  allowance.pause(10, T); // Doesn't make it shorter.
  assert.equal(allowance.wait(1, "none", T), 30);
  assert.equal(allowance.wait(1, "some", T + 29_500), 1);
  assert.equal(allowance.wait(1, "none", T + 30_000), 0);
});

test("an answer without the header changes nothing", () => {
  const allowance = new Allowance();
  allowance.update(told(5), T);
  allowance.update(new Headers(), T + 1000);
  assert.equal(allowance.wait(1, "some", T + 1000), 59);
});
