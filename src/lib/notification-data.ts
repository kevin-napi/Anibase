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
import { block, notification, post, profile, topic } from "@/db/schema";
import { POSTS_BEFORE } from "./forum-data";
import { groupReplies, type Notice, type Reply } from "./notifications";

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

/** How many of the latest replies the bell looks at, and lines it shows. */
const BELL_REPLIES = 20;
const BELL_LINES = 5;

export async function getLatest(userId: string): Promise<Notice[]> {
  const replies = await getReplies(userId, BELL_REPLIES);
  return groupReplies(replies).slice(0, BELL_LINES);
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

/** Marks these posts as read, or everything without any. */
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
