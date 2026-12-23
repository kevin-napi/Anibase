import "server-only";
import {
  and,
  count,
  desc,
  eq,
  gt,
  inArray,
  isNull,
  notExists,
  or,
  sql,
} from "drizzle-orm";
import { getDb } from "@/db";
import {
  airingNotification,
  block,
  friendship,
  notification,
  notificationSettings,
  post,
  profile,
  topic,
} from "@/db/schema";
import { POSTS_BEFORE } from "./forum-data";
import { otherOf } from "./friend-data";
import {
  clearMessageNotices,
  countMessageNotices,
  getMessageNotices,
} from "./message-data";
import {
  airingNotice,
  friendNotice,
  groupReplies,
  sortNotices,
  type AiringItem,
  type FriendItem,
  type Notice,
  type Reply,
  type SwitchName,
  type Switches,
} from "./notifications";

// Callers must pass the id of the signed-in user, never one from the browser.

function requireDb() {
  const db = getDb();
  if (!db) throw new Error("DATABASE_URL is not set");
  return db;
}

/** Leaves out what a moderator removed or someone this person blocked wrote. */
const isVisible = and(
  isNull(post.removedAt),
  isNull(topic.removedAt),
  notExists(
    sql`(select 1 from ${block} where ${block.userId} = ${notification.userId} and ${block.blockedId} = ${post.userId})`,
  ),
);

export async function countUnread(userId: string): Promise<number> {
  const [replies, airings, friends, messages] = await Promise.all([
    countUnreadReplies(userId),
    countUnreadAirings(userId),
    countUnreadFriends(userId),
    countMessageNotices(userId),
  ]);
  return replies + airings + friends + messages;
}

async function countUnreadAirings(userId: string): Promise<number> {
  const [row] = await requireDb()
    .select({ count: count() })
    .from(airingNotification)
    .where(isUnreadAiring(userId));
  return row.count;
}

async function countUnreadReplies(userId: string): Promise<number> {
  const [row] = await requireDb()
    .select({ count: count() })
    .from(notification)
    .innerJoin(post, eq(post.id, notification.postId))
    .innerJoin(topic, eq(topic.id, post.topicId))
    .where(
      and(
        eq(notification.userId, userId),
        isNull(notification.readAt),
        isVisible,
      ),
    );
  return row.count;
}

/**
 * Replies and topics this person was told about: unread ones first, then
 * newest first.
 */
export async function getReplies(
  userId: string,
  limit: number,
): Promise<Reply[]> {
  const rows = await requireDb()
    .select({
      postId: post.id,
      before: POSTS_BEFORE,
      topicId: post.topicId,
      title: topic.title,
      board: topic.board,
      authorId: post.userId,
      authorName: profile.name,
      isQuote: notification.isQuote,
      isOpening: post.isOpening,
      readAt: notification.readAt,
      createdAt: post.createdAt,
    })
    .from(notification)
    .innerJoin(post, eq(post.id, notification.postId))
    .innerJoin(topic, eq(topic.id, post.topicId))
    .leftJoin(profile, eq(profile.userId, post.userId))
    .where(and(eq(notification.userId, userId), isVisible))
    .orderBy(sql`${notification.readAt} is not null`, desc(post.id))
    .limit(limit);
  return rows.map(({ readAt, ...row }) => ({ ...row, isUnread: !readAt }));
}

/** Planned anime this person was told about, in the order of getReplies. */
async function getAirings(
  userId: string,
  limit: number,
): Promise<AiringItem[]> {
  const { readAt, createdAt, mediaId } = airingNotification;
  const rows = await requireDb()
    .select()
    .from(airingNotification)
    .where(isTheirAiring(userId))
    .orderBy(sql`${readAt} is not null`, desc(createdAt), mediaId)
    .limit(limit);
  return rows.map((row) => ({ ...row, isUnread: !row.readAt }));
}

/** How long people hear that a request was accepted, in days. */
const NEW_FRIEND_DAYS = 30;

/**
 * Requests to this person that they haven't answered, and their own that were
 * accepted lately. These come from the friendships themselves.
 */
const isFriendNews = (userId: string) =>
  or(
    and(eq(friendship.toId, userId), isNull(friendship.acceptedAt)),
    and(
      eq(friendship.fromId, userId),
      gt(
        friendship.acceptedAt,
        sql`now() - make_interval(days => ${NEW_FRIEND_DAYS})`,
      ),
    ),
  );

const wantsFriendNews = (userId: string) =>
  notExists(
    sql`(select 1 from ${notificationSettings} where ${notificationSettings.userId} = ${userId} and not ${notificationSettings.friends})`,
  );

// Both leave out people without a public profile, like the friends page.

export async function countUnreadFriends(userId: string): Promise<number> {
  const [row] = await requireDb()
    .select({ count: count() })
    .from(friendship)
    .innerJoin(profile, eq(profile.userId, otherOf(userId)))
    .where(
      and(
        isFriendNews(userId),
        wantsFriendNews(userId),
        isNull(friendship.readAt),
      ),
    );
  return row.count;
}

/** In the order of getReplies. */
async function getFriendNews(
  userId: string,
  limit: number,
): Promise<FriendItem[]> {
  const { createdAt, acceptedAt, readAt } = friendship;
  const at = sql`coalesce(${acceptedAt}, ${createdAt})`;
  const rows = await requireDb()
    .select({
      userId: profile.userId,
      name: profile.name,
      createdAt,
      acceptedAt,
      readAt,
    })
    .from(friendship)
    .innerJoin(profile, eq(profile.userId, otherOf(userId)))
    .where(and(isFriendNews(userId), wantsFriendNews(userId)))
    .orderBy(sql`${readAt} is not null`, desc(at))
    .limit(limit);
  return rows.map(({ createdAt, acceptedAt, readAt, ...row }) => ({
    ...row,
    isAccepted: acceptedAt !== null,
    isUnread: !readAt,
    at: acceptedAt ?? createdAt,
  }));
}

export async function markFriendsRead(userId: string) {
  await requireDb()
    .update(friendship)
    .set({ readAt: new Date() })
    .where(and(isFriendNews(userId), isNull(friendship.readAt)));
}

/** The lines for the bell and its page, from the latest of each kind. */
export async function getNotices(
  userId: string,
  limit: number,
  now: Date,
): Promise<Notice[]> {
  const [replies, airings, friends, messages] = await Promise.all([
    getReplies(userId, limit),
    getAirings(userId, limit),
    getFriendNews(userId, limit),
    getMessageNotices(userId, limit),
  ]);
  return sortNotices(
    groupReplies(replies),
    airings.map((airing) => airingNotice(airing, now)),
    friends.map(friendNotice),
    messages,
  );
}

/** How many of the latest of each kind the bell looks at, and lines it shows. */
const BELL_LATEST = 20;
const BELL_LINES = 5;

export async function getLatest(userId: string, now: Date): Promise<Notice[]> {
  return (await getNotices(userId, BELL_LATEST, now)).slice(0, BELL_LINES);
}

/** Which of these posts this person has an unread notification for. */
export async function getUnseen(
  userId: string,
  postIds: number[],
): Promise<number[]> {
  const rows = await requireDb()
    .select({ postId: notification.postId })
    .from(notification)
    .where(
      and(
        eq(notification.userId, userId),
        isNull(notification.readAt),
        inArray(notification.postId, postIds),
      ),
    );
  return rows.map(({ postId }) => postId);
}

/** Marks these posts as read, or all posts without any. */
export async function markRead(userId: string, postIds?: number[]) {
  await requireDb()
    .update(notification)
    .set({ readAt: new Date() })
    .where(
      and(
        eq(notification.userId, userId),
        isNull(notification.readAt),
        postIds && inArray(notification.postId, postIds),
      ),
    );
}

/** Leaves out new episodes, which people were told about for a short while. */
const isTheirAiring = (userId: string) =>
  and(
    eq(airingNotification.userId, userId),
    eq(airingNotification.news, "upcoming"),
  );

const isUnreadAiring = (userId: string, mediaId?: number) =>
  and(
    isTheirAiring(userId),
    isNull(airingNotification.readAt),
    mediaId === undefined ? undefined : eq(airingNotification.mediaId, mediaId),
  );

export async function hasUnreadAirings(
  userId: string,
  mediaId: number,
): Promise<boolean> {
  const rows = await requireDb()
    .select({ mediaId: airingNotification.mediaId })
    .from(airingNotification)
    .where(isUnreadAiring(userId, mediaId))
    .limit(1);
  return rows.length > 0;
}

/** Marks what's new about one anime as read, or about all of them. */
export async function markAiringsRead(userId: string, mediaId?: number) {
  await requireDb()
    .update(airingNotification)
    .set({ readAt: new Date() })
    .where(isUnreadAiring(userId, mediaId));
}

export async function markAllRead(userId: string) {
  await Promise.all([
    markRead(userId),
    markAiringsRead(userId),
    markFriendsRead(userId),
    clearMessageNotices(userId),
  ]);
}

export async function getSwitches(userId: string): Promise<Switches> {
  const { upcoming, replies, topics, friends, messages } = notificationSettings;
  const [row] = await requireDb()
    .select({ upcoming, replies, topics, friends, messages })
    .from(notificationSettings)
    .where(eq(notificationSettings.userId, userId));
  return (
    row ?? {
      upcoming: true,
      replies: true,
      topics: true,
      friends: true,
      messages: true,
    }
  );
}

export async function saveSwitch(
  userId: string,
  name: SwitchName,
  isOn: boolean,
) {
  const change = { [name]: isOn };
  await requireDb()
    .insert(notificationSettings)
    .values({ userId, ...change })
    .onConflictDoUpdate({ target: notificationSettings.userId, set: change });
}
