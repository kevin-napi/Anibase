import assert from "node:assert/strict";
import { test } from "node:test";
import { canRemove } from "./gallery.ts";

test("people can remove what they added, and staff everything", () => {
  assert.equal(canRemove("ann", "ann", false), true);
  assert.equal(canRemove("ann", "bob", false), false);
  assert.equal(canRemove("ann", null, false), false);
  assert.equal(canRemove("ann", "mod", true), true);
  // Whoever added it is gone: that isn't someone who's signed out.
  assert.equal(canRemove(null, null, false), false);
  assert.equal(canRemove(null, "bob", false), false);
  assert.equal(canRemove(null, "mod", true), true);
});
