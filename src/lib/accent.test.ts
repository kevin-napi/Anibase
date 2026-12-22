import assert from "node:assert/strict";
import { test } from "node:test";
import { readableAccent } from "./accent.ts";

test("bright cover colors are used as they are", () => {
  assert.equal(readableAccent("#a1e435"), "#a1e435");
});

test("dark cover colors are lightened until readable, keeping their hue", () => {
  const accent = readableAccent("#5d1a1a")!;
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(accent.slice(i, i + 2), 16));
  assert.ok(r > 0x5d && r > g && g === b);
  assert.match(readableAccent("#000000")!, /^#([89a]\w)\1\1$/);
});

test("missing or malformed colors fall back to the default accent", () => {
  for (const bad of [null, "", "red", "#fff", "#12345g", "#a1e435;x"]) {
    assert.equal(readableAccent(bad), null);
  }
});
