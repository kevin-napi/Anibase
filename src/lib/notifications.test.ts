import assert from "node:assert/strict";
import { test } from "node:test";
import { groupReplies, type Reply } from "./notifications.ts";

const reply = (postId: number, more: Partial<Reply> = {}): Reply => ({
  postId,
  before: postId - 1,
  topicId: 1,
  title: "Topic",
  board: "anime",
  authorId: `user ${postId}`,
  authorName: `Person ${postId}`,
  isQuote: false,
  isUnread: true,
  createdAt: new Date(postId * 1000),
  ...more,
});

test("replies to one topic share a line that starts at the oldest", () => {
  const [notice, ...rest] = groupReplies([reply(9), reply(8), reply(7)]);
  assert.equal(rest.length, 0);
  assert.equal(notice.text, "Person 9 and 2 others replied to");
  assert.deepEqual(notice.first, { postId: 7, before: 6 });
  assert.deepEqual(notice.at, new Date(9000));
});

test("the same person twice is one person", () => {
  const same = { authorId: "a", authorName: "Mona" };
  const [notice] = groupReplies([reply(3, same), reply(2, same)]);
  assert.equal(notice.text, "Mona replied to");
});

test("quotes, read replies and other topics keep their own lines", () => {
  const notices = groupReplies([
    reply(6, { isQuote: true, authorName: null }),
    reply(5),
    reply(4, { topicId: 2 }),
    reply(3, { isUnread: false }),
    reply(2, { isQuote: true }),
  ]);
  assert.deepEqual(
    notices.map(({ text }) => text),
    [
      "Someone quoted you in",
      "Person 5 replied to",
      "Person 4 replied to",
      "Person 3 replied to",
      "Person 2 quoted you in",
    ],
  );
});
