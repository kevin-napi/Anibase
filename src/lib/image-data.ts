import "server-only";
import { randomBytes } from "node:crypto";
import { and, count, eq, gt, isNull, lt, sql, sum } from "drizzle-orm";
import { getDb } from "@/db";
import { image, post, topic, user } from "@/db/schema";
import type { ImageInfo } from "./image-file";

function requireDb() {
  const db = getDb();
  if (!db) throw new Error("DATABASE_URL is not set");
  return db;
}

const DAY = 24 * 60 * 60 * 1000;
const MAX_PER_DAY = 40;
/** Pictures share the database's space, so they must never fill it. */
const MAX_TOTAL_BYTES = 500 * 1024 * 1024;
/** So that a few people can't use all of it. */
const MAX_BYTES_EACH = 50 * 1024 * 1024;
/**
 * In someone's first week, and for all of those people together, so that a
 * bunch of new accounts can't use it up either.
 */
const NEWCOMER_DAYS = 7;
const MAX_NEWCOMER_BYTES = 10 * 1024 * 1024;
const MAX_NEWCOMERS_BYTES = 100 * 1024 * 1024;

/** Keeps an uploaded picture until its post is sent. */
export async function saveImage(
  userId: string,
  { type, width, height }: ImageInfo,
  data: Buffer,
): Promise<{ id: string } | { error: string }> {
  const db = requireDb();
  const dayAgo = new Date(Date.now() - DAY);
  // Pictures of posts that were never sent.
  await db
    .delete(image)
    .where(and(isNull(image.postId), lt(image.createdAt, dayAgo)));
  return db.transaction(async (tx) => {
    // One upload at a time per person, so the limits can't be raced past.
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtextextended(${userId}, 0))`,
    );
    const size = sum(image.size).mapWith(Number);
    const [total] = await tx.select({ size }).from(image);
    const [own] = await tx
      .select({
        size,
        recent: count(sql`case when ${gt(image.createdAt, dayAgo)} then 1 end`),
      })
      .from(image)
      .where(eq(image.userId, userId));
    const weekAgo = new Date(Date.now() - NEWCOMER_DAYS * DAY);
    const isNew = gt(user.createdAt, weekAgo);
    const [newcomer] = await tx
      .select({ id: user.id })
      .from(user)
      .where(and(eq(user.id, userId), isNew));
    const [newcomers] = newcomer
      ? await tx
          .select({ size })
          .from(image)
          .innerJoin(user, eq(user.id, image.userId))
          .where(isNew)
      : [];
    if (
      (total.size ?? 0) + data.length > MAX_TOTAL_BYTES ||
      (newcomers?.size ?? 0) + data.length > MAX_NEWCOMERS_BYTES
    ) {
      console.error("Pictures have used up their space");
      return { error: "Anistub has no room for more images right now." };
    }
    if (newcomer && (own.size ?? 0) + data.length > MAX_NEWCOMER_BYTES) {
      return {
        error:
          "New accounts have 10 MB for images in their first week. Delete an older post with images to make room.",
      };
    }
    if ((own.size ?? 0) + data.length > MAX_BYTES_EACH) {
      return {
        error:
          "Your images have used up your 50 MB. Delete an older post with images to make room.",
      };
    }
    if (own.recent >= MAX_PER_DAY) {
      return {
        error: `You can add ${MAX_PER_DAY} images a day. Try tomorrow.`,
      };
    }
    const id = randomBytes(16).toString("base64url");
    await tx
      .insert(image)
      .values({ id, userId, type, width, height, size: data.length, data });
    return { id };
  });
}

/** A picture in a post, and whether a moderator removed that. */
export async function getImage(id: string) {
  const [row] = await requireDb()
    .select({
      type: image.type,
      data: image.data,
      postRemovedAt: post.removedAt,
      topicRemovedAt: topic.removedAt,
    })
    .from(image)
    .innerJoin(post, eq(post.id, image.postId))
    .innerJoin(topic, eq(topic.id, post.topicId))
    .where(eq(image.id, id));
  if (!row) return null;
  const { type, data, postRemovedAt, topicRemovedAt } = row;
  return { type, data, isRemoved: Boolean(postRemovedAt ?? topicRemovedAt) };
}
