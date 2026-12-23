import "server-only";
import {
  and,
  count,
  desc,
  eq,
  inArray,
  isNull,
  notExists,
  sql,
} from "drizzle-orm";
import { getDb } from "@/db";
import {
  airingNotification,
  block,
  notification,
  notificationSettings,
  post,
  profile,
  topic,
} from "@/db/schema";
import { POSTS_BEFORE } from "./forum-data";
import {
  groupAirings,
  groupReplies,
  sortNotices,
  type AiringItem,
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

/** Counts every reply, but several new episodes of one anime only once. */
export async function countUnread(userId: string): Promise<number> {
  const [replies, airings] = await Promise.all([
    countUnreadReplies(userId),
    countUnreadAirings(userId),
  ]);
  return replies + airings;
}

async function countUnreadAirings(userId: string): Promise<number> {
  const { mediaId, news, readAt } = airingNotification;
  const [row] = await requireDb()
    .select({
      count: sql<number>`count(distinct (${mediaId}, ${news}))`.mapWith(Number),
    })
    .from(airingNotification)
    .where(and(eq(airingNotification.userId, userId), isNull(readAt)));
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

/** Replies this person was told about: unread ones first, then newest first. */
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

/** Episodes this person was told about, in the order of getReplies. */
async function getAirings(
  userId: string,
  limit: number,
): Promise<AiringItem[]> {
  const { readAt, airsAt, mediaId, episode } = airingNotification;
  const rows = await requireDb()
    .select()
    .from(airingNotification)
    .where(eq(airingNotification.userId, userId))
    .orderBy(sql`${readAt} is not null`, desc(airsAt), mediaId, desc(episode))
    .limit(limit);
  return rows.map((row) => ({ ...row, isUnread: !row.readAt }));
}

/** The lines for the bell and its page, from the latest of each kind. */
export async function getNotices(
  userId: string,
  limit: number,
  now: Date,
): Promise<Notice[]> {
  const [replies, airings] = await Promise.all([
    getReplies(userId, limit),
    getAirings(userId, limit),
  ]);
  return sortNotices(groupReplies(replies), groupAirings(airings, now));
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

/** Marks these posts as read, or all replies without any. */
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

const isUnreadAiring = (userId: string, mediaId?: number) =>
  and(
    eq(airingNotification.userId, userId),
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

export async function getSwitches(userId: string): Promise<Switches> {
  const { episodes, upcoming, replies } = notificationSettings;
  const [row] = await requireDb()
    .select({ episodes, upcoming, replies })
    .from(notificationSettings)
    .where(eq(notificationSettings.userId, userId));
  return row ?? { episodes: true, upcoming: true, replies: true };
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
