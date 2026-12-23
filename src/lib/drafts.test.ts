import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import {
  draftKey,
  forgetDrafts,
  readDraft,
  saveDraft,
  setLeaving,
} from "./drafts.ts";

// Like the browser's, where Object.keys gives the keys.
function fakeStorage() {
  const storage: Record<string, unknown> = {};
  const add = (name: string, value: unknown) =>
    Object.defineProperty(storage, name, { value });
  add("getItem", (key: string) => storage[key] ?? null);
  add("setItem", (key: string, text: string) => void (storage[key] = text));
  add("removeItem", (key: string) => void delete storage[key]);
  return storage;
}

const use = (value: unknown) =>
  Object.defineProperty(globalThis, "sessionStorage", {
    value,
    configurable: true,
  });

const KEY = draftKey("ann", "bob");

beforeEach(() => {
  use(fakeStorage());
  setLeaving(false);
});
afterEach(() => Reflect.deleteProperty(globalThis, "sessionStorage"));

test("a draft is kept until it's sent, for one person only", () => {
  saveDraft(KEY, "Hi");
  assert.equal(readDraft(KEY), "Hi");
  assert.equal(readDraft(draftKey("cat", "bob")), "");
  saveDraft(KEY, "");
  assert.deepEqual(Object.keys(sessionStorage), []);
});

test("signing out forgets every draft and nothing else", () => {
  sessionStorage.setItem("other", "1");
  saveDraft(KEY, "Hi");
  saveDraft(draftKey("ann", "cat"), "Hey");
  forgetDrafts();
  assert.deepEqual(Object.keys(sessionStorage), ["other"]);
});

test("nothing is saved while leaving, but it is if that failed", () => {
  saveDraft(KEY, "Before");
  setLeaving(true);
  saveDraft(KEY, "During");
  assert.notEqual(readDraft(KEY), "During");
  setLeaving(false);
  saveDraft(KEY, "After");
  assert.equal(readDraft(KEY), "After");
});

test("browsers that keep nothing don't break the page", () => {
  use(undefined);
  saveDraft(KEY, "Hi");
  forgetDrafts();
  assert.equal(readDraft(KEY), "");
});
