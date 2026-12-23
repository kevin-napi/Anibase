import assert from "node:assert/strict";
import { test } from "node:test";
import {
  addLatest,
  addOlder,
  isUserId,
  MAX_MESSAGE,
  parseMessage,
  type MessagePage,
} from "./messages.ts";

const page = (ids: number[], hasOlder = false, body = "Hi"): MessagePage => ({
  messages: ids.map((id) => ({ id, isOwn: false, body, at: new Date(id) })),
  hasOlder,
});
const ids = ({ messages }: MessagePage) => messages.map(({ id }) => id);

test("messages need something to read and have a limit", () => {
  assert.deepEqual(parseMessage("  Hi\r\nthere  "), { body: "Hi\nthere" });
  assert.deepEqual(parseMessage("<b>a</b>"), { body: "<b>a</b>" });
  const longest = "😀".repeat(MAX_MESSAGE);
  assert.deepEqual(parseMessage(longest), { body: longest });
  for (const bad of ["", " \n ", "\u200b", `${longest}a`, null, ["Hi"], {}]) {
    assert.ok("error" in parseMessage(bad));
  }
});

test("only what looks like an id counts as one", () => {
  assert.ok(isUserId("Ab3dEf9hIjKlMnOpQrStUvWxYz012345"));
  for (const bad of ["", "a b", "a/../b", "a".repeat(65), 5, null, ["a"]]) {
    assert.ok(!isUserId(bad));
  }
});

test("new messages join the ones on the page", () => {
  assert.deepEqual(ids(addLatest(page([]), page([1]))), [1]);
  assert.deepEqual(ids(addLatest(page([1]), page([]))), [1]);
  const more = addLatest(page([3, 4], true), page([2, 3, 4, 5], false));
  assert.deepEqual(ids(more), [3, 4, 5]);
  assert.equal(more.hasOlder, true);
  // One that came in just before their own, which was added first.
  assert.deepEqual(ids(addLatest(page([1, 3]), page([1, 2, 3]))), [1, 2, 3]);
  // A late answer takes nothing away.
  assert.deepEqual(ids(addLatest(page([1, 2]), page([1]))), [1, 2]);
});

test("a removed message changes on the page", () => {
  const removed = page([2]);
  removed.messages[0].body = null;
  const { messages } = addLatest(page([1, 2]), removed);
  assert.deepEqual(
    messages.map(({ body }) => body),
    ["Hi", null],
  );
});

test("a gap starts the page over, so nothing is skipped", () => {
  const latest = page([8, 9], true);
  assert.deepEqual(addLatest(page([1, 2]), latest), latest);
});

test("earlier messages go on top, once", () => {
  const all = addOlder(page([3, 4], true), page([1, 2, 3]));
  assert.deepEqual(ids(all), [1, 2, 3, 4]);
  assert.equal(all.hasOlder, false);
});
