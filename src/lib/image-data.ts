import "server-only";
import { randomBytes } from "node:crypto";
import { and, count, eq, gt, isNull, lt, sum } from "drizzle-orm";
import { getDb } from "@/db";
import { image, post, topic } from "@/db/schema";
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
  const [[total], [recent]] = await Promise.all([
    db.select({ size: sum(image.size).mapWith(Number) }).from(image),
    db
      .select({ count: count() })
      .from(image)
      .where(and(eq(image.userId, userId), gt(image.createdAt, dayAgo))),
  ]);
  if ((total.size ?? 0) + data.length > MAX_TOTAL_BYTES) {
    console.error("Pictures have used up their space");
    return { error: "Anibase has no room for more images right now." };
  }
  if (recent.count >= MAX_PER_DAY) {
    return { error: `You can add ${MAX_PER_DAY} images a day. Try tomorrow.` };
  }
  const id = randomBytes(16).toString("base64url");
  await db
    .insert(image)
    .values({ id, userId, type, width, height, size: data.length, data });
  return { id };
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
