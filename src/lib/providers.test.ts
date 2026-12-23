import assert from "node:assert/strict";
import { test } from "node:test";
import { safeReturnPath } from "./providers.ts";

test("signing in returns to pages of ours, and nowhere else", () => {
  for (const path of [
    "/upcoming",
    "/list",
    "/anime/1",
    "/character/40",
    "/voice-actor/95011",
    "/forum/topic/2",
    "/messages",
    "/messages/aB-c_1",
  ]) {
    assert.equal(safeReturnPath(path), path);
  }
  for (const path of [
    "//evil.test",
    "https://evil.test",
    "https://evil.test/anime/1",
    "//evil.test/character/40",
    "/anime/1\n//evil.test",
    "/upcoming/x",
    "/character/x",
    "/messages/a/b",
    "/messages/..",
    "",
  ]) {
    assert.equal(safeReturnPath(path), "/");
  }
});
