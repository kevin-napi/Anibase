import assert from "node:assert/strict";
import { test } from "node:test";
import {
  groupAirings,
  groupReplies,
  isSwitchName,
  sortNotices,
  type AiringItem,
  type AiringNotice,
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

const now = new Date("2026-12-23T12:00:00Z");
const hours = (count: number) => new Date(now.getTime() + count * 3_600_000);
const airing = (
  episode: number,
  more: Partial<AiringItem> = {},
): AiringItem => ({
  mediaId: 1,
  episode,
  news: "episode",
  title: "Frieren",
  airsAt: hours(-1),
  createdAt: hours(0),
  isUnread: true,
  ...more,
});
const read = ({ before, title, after }: AiringNotice) => before + title + after;
const lines = (...items: AiringItem[]) => groupAirings(items, now).map(read);

test("new episodes of one anime share a line", () => {
  assert.deepEqual(lines(airing(5)), ["Episode 5 of Frieren is out"]);
  assert.deepEqual(lines(airing(2), airing(1)), [
    "Episodes 1 and 2 of Frieren are out",
  ]);
  assert.deepEqual(lines(airing(3), airing(1), airing(2)), [
    "Episodes 1 to 3 of Frieren are out",
  ]);
  assert.deepEqual(lines(airing(9), airing(5), airing(3)), [
    "Episodes 3, 5 and 9 of Frieren are out",
  ]);
});

test("other anime, read ones and starts keep their own lines", () => {
  assert.deepEqual(
    lines(
      airing(2),
      airing(2, { mediaId: 2, title: "Mushishi" }),
      airing(1, { isUnread: false }),
      airing(1, { news: "upcoming", isUnread: false }),
    ),
    [
      "Episode 2 of Frieren is out",
      "Episode 2 of Mushishi is out",
      "Episode 1 of Frieren is out",
      "Frieren has started",
    ],
  );
});

test("a start counts down until it's there", () => {
  const start = (airsAt: Date) =>
    lines(airing(1, { news: "upcoming", airsAt }));
  assert.deepEqual(start(hours(5.5)), ["Frieren starts in 5h 30m"]);
  assert.deepEqual(start(hours(0)), ["Frieren has started"]);
});

test("unread notices come first, then the newest", () => {
  const replies = groupReplies([
    reply(1, { createdAt: hours(-2), title: "a" }),
    reply(2, { createdAt: hours(-1), isUnread: false, title: "b" }),
  ]);
  const airings = groupAirings(
    [
      airing(1, { airsAt: hours(-1), title: "c" }),
      airing(2, { mediaId: 2, airsAt: hours(-3), title: "d" }),
      airing(3, { mediaId: 3, airsAt: hours(0), isUnread: false, title: "e" }),
    ],
    now,
  );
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
