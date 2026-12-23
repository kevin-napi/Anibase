import assert from "node:assert/strict";
import { test } from "node:test";
import { joinedOn, machineLines } from "./passport.ts";

const joined = new Date("2026-12-31T23:59:59Z");
const nameLine = (name: string, handle = "mika_1") =>
  machineLines({ name, handle }, joined)[0].replace(/<+$/, "");

test("names are written like in a passport", () => {
  const [name, since] = machineLines({ name: "Mika", handle: "x" }, joined);
  assert.match(name, /^P<ANISTUB<<MIKA<+$/);
  assert.match(since, /^ON<BOARD<SINCE<DEC<2026<+$/);
  assert.equal(name.length, since.length);
  assert.equal(nameLine("José  O'Néill!"), "P<ANISTUB<<JOSE<O<NEILL");
});

test("names without Latin letters use the username", () => {
  assert.equal(nameLine("さくら"), "P<ANISTUB<<MIKA<1");
  assert.equal(nameLine("★"), "P<ANISTUB<<MIKA<1");
});

test("long names don't make the lines longer", () => {
  const lines = machineLines({ name: "W".repeat(90), handle: "w" }, joined);
  assert.equal(lines[0].length, lines[1].length);
});

test("the month someone joined is in UTC", () => {
  assert.equal(joinedOn(joined), "On board since December 2026");
});
