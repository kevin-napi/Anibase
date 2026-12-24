import "server-only";
import { randomBytes } from "node:crypto";
import {
  and,
  count,
  eq,
  gt,
  inArray,
  isNull,
  lt,
  sql,
  type SQL,
} from "drizzle-orm";
import { getDb } from "@/db";
import { image, post, topic, user } from "@/db/schema";
import type { ImageInfo } from "./image-file";

function requireDb() {
  const db = getDb();
  if (!db) throw new Error("DATABASE_URL is not set");
  return db;
}

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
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

/**
 * Deletes pictures whose posts were never sent. Skips those that are being
 * added to a post right now.
 */
async function deleteUnsent(
  db: Pick<ReturnType<typeof requireDb>, "select" | "delete">,
  before: Date,
  condition?: SQL,
) {
  const unsent = db
    .select({ id: image.id })
    .from(image)
    .where(and(isNull(image.postId), lt(image.createdAt, before), condition))
    .for("update", { skipLocked: true });
  await db.delete(image).where(inArray(image.id, unsent));
}

/** Keeps an uploaded picture until its post is sent. */
export async function saveImage(
  userId: string,
  { type, width, height }: ImageInfo,
  data: Buffer,
): Promise<{ id: string } | { error: string }> {
  const db = requireDb();
  const dayAgo = new Date(Date.now() - DAY);
  await deleteUnsent(db, dayAgo);
  return db.transaction(async (tx) => {
    // One upload at a time per person, so the limits can't be raced past.
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtextextended(${userId}, 0))`,
    );
    // Before anything is deleted, or that would make room for more in a day.
    const [{ recent }] = await tx
      .select({ recent: count() })
      .from(image)
      .where(and(eq(image.userId, userId), gt(image.createdAt, dayAgo)));
    const weekAgo = new Date(Date.now() - NEWCOMER_DAYS * DAY);
    const isNew = gt(user.createdAt, weekAgo);
    const [newcomer] = await tx
      .select({ id: user.id })
      .from(user)
      .where(and(eq(user.id, userId), isNew));
    const measure = async () => {
      const sumOf = (condition: SQL) =>
        sql`coalesce(sum(${image.size}) filter (where ${condition}), 0)`.mapWith(
          Number,
        );
      const [used] = await tx
        .select({
          total: sumOf(sql`true`),
          newcomers: sumOf(isNew),
          own: sumOf(eq(image.userId, userId)),
        })
        .from(image)
        .leftJoin(user, eq(user.id, image.userId));
      return {
        isFull: used.total + data.length > MAX_TOTAL_BYTES,
        isFullForNewcomers:
          newcomer !== undefined &&
          used.newcomers + data.length > MAX_NEWCOMERS_BYTES,
        own: used.own + data.length,
      };
    };
    let used = await measure();
    if (used.isFull || used.isFullForNewcomers) {
      // Nobody can see pictures that weren't sent, so they mustn't keep others
      // from adding theirs. Most posts are sent within an hour.
      const newcomers = tx.select({ id: user.id }).from(user).where(isNew);
      await deleteUnsent(
        tx,
        new Date(Date.now() - HOUR),
        used.isFull ? undefined : inArray(image.userId, newcomers),
      );
      used = await measure();
    }
    if (used.isFull || used.isFullForNewcomers) {
      console.error("Pictures have used up their space");
      return { error: "Anistub has no room for more images right now." };
    }
    if (newcomer && used.own > MAX_NEWCOMER_BYTES) {
      return {
        error:
          "New accounts have 10 MB for images in their first week. Delete an older post with images to make room.",
      };
    }
    if (used.own > MAX_BYTES_EACH) {
      return {
        error:
          "Your images have used up your 50 MB. Delete an older post with images to make room.",
      };
    }
    if (recent >= MAX_PER_DAY) {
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
