import assert from "node:assert/strict";
import { test } from "node:test";
import {
  airingNotice,
  groupReplies,
  isSwitchName,
  sortNotices,
  type AiringItem,
  type Reply,
} from "./notifications.ts";

const reply = (postId: number, more: Partial<Reply> = {}): Reply => ({
  postId,
  before: postId - 1,
  topicId: 1,
  title: "Topic",
  board: "anime",
  authorId: `user ${postId}`,
  authorName: `Person ${postId}`,
  isQuote: false,
  isOpening: false,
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

test("a new topic keeps its own line", () => {
  const [topic, answer] = groupReplies([
    reply(3, { isOpening: true, authorName: "Mona" }),
    reply(2),
  ]);
  assert.equal(topic.text, "Mona started");
  assert.equal(answer.text, "Person 2 replied to");
});

const now = new Date("2026-12-23T12:00:00Z");
const hours = (count: number) => new Date(now.getTime() + count * 3_600_000);
const airing = (mediaId: number, more: Partial<AiringItem> = {}) =>
  airingNotice(
    {
      mediaId,
      title: "Frieren",
      airsAt: hours(5.5),
      createdAt: hours(0),
      isUnread: true,
      ...more,
    },
    now,
  );

test("a start counts down until it's there", () => {
  assert.equal(airing(1).text, "starts in 5h 30m");
  assert.equal(airing(1, { airsAt: hours(0) }).text, "has started");
});

test("unread notices come first, then the newest", () => {
  const replies = groupReplies([
    reply(1, { createdAt: hours(-2), title: "a" }),
    reply(2, { createdAt: hours(-1), isUnread: false, title: "b" }),
  ]);
  const airings = [
    airing(1, { createdAt: hours(-1), title: "c" }),
    airing(2, { createdAt: hours(-3), title: "d" }),
    airing(3, { createdAt: hours(0), isUnread: false, title: "e" }),
  ];
  assert.deepEqual(
    sortNotices(replies, airings).map(({ title }) => title),
    ["c", "a", "d", "e", "b"],
  );
});

test("only real switches count", () => {
  assert.ok(isSwitchName("replies"));
  assert.ok(!isSwitchName("userId"));
  assert.ok(!isSwitchName(null));
});
