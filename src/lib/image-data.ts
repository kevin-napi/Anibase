import "server-only";
import { randomBytes } from "node:crypto";
import { and, count, eq, gt, isNull, lt, sql, sum } from "drizzle-orm";
import { unionAll } from "drizzle-orm/pg-core";
import { getDb } from "@/db";
import { image, keptImage, keptPost, post, topic } from "@/db/schema";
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
    // Kept copies take up space too, so deleting a reported post doesn't make
    // room for more.
    const every = unionAll(
      tx
        .select({
          userId: sql<string | null>`${image.userId}`.as("user_id"),
          size: image.size,
          createdAt: image.createdAt,
        })
        .from(image),
      tx
        .select({
          userId: sql<string | null>`${keptPost.userId}`.as("user_id"),
          size: keptImage.size,
          createdAt: keptImage.createdAt,
        })
        .from(keptImage)
        .innerJoin(keptPost, eq(keptPost.id, keptImage.keptPostId)),
    ).as("every");
    const size = sum(every.size).mapWith(Number);
    const [total] = await tx.select({ size }).from(every);
    const [own] = await tx
      .select({
        size,
        recent: count(sql`case when ${gt(every.createdAt, dayAgo)} then 1 end`),
      })
      .from(every)
      .where(eq(every.userId, userId));
    if ((total.size ?? 0) + data.length > MAX_TOTAL_BYTES) {
      console.error("Pictures have used up their space");
      return { error: "Anistub has no room for more images right now." };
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
