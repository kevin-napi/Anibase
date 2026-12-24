import "server-only";
import { and, count, desc, eq, isNotNull, isNull } from "drizzle-orm";
import { getDb } from "@/db";
import { listEntry, profile, review, user, moderator } from "@/db/schema";
import { keepEditedReview, keepReview } from "./kept-data";
import type { ListEntry } from "./list";
import { parsePicture, type Picture } from "./profile";
import type { ReviewInput } from "./review";
import type { MediaKind } from "./types";
import { STAFF_ROLE, type StaffRole } from "./staff";

// Callers must pass the id of the signed-in user when writing, never one from
// the browser.

function requireDb() {
  const db = getDb();
  if (!db) throw new Error("DATABASE_URL is not set");
  return db;
}

export type Review = ReviewInput & {
  mediaId: number;
  kind: MediaKind;
  createdAt: Date;
  updatedAt: Date;
  /** The writer's list entry as it is now; null once it's off their list. */
  entry: ListEntry | null;
};

export const REVIEW_FIELDS = {
  mediaId: review.mediaId,
  kind: review.kind,
  body: review.body,
  hasSpoilers: review.hasSpoilers,
  createdAt: review.createdAt,
  updatedAt: review.updatedAt,
  entry: {
    status: listEntry.status,
    score: listEntry.score,
    progress: listEntry.progress,
  },
};

/** Joins a review to its writer's own list entry. */
export const ownEntry = and(
  eq(listEntry.userId, review.userId),
  eq(listEntry.mediaId, review.mediaId),
);

export type SignedReview = Review & {
  handle: string;
  name: string;
  picture: Picture;
  loginImage: string | null;
  /** What the writer does here. Null for most. */
  role: StaffRole | null;
};

/** One page of reviews, newest first. Ones without a profile stay hidden. */
export async function getReviews(
  mediaId: number,
  page: number,
  pageSize: number,
): Promise<SignedReview[]> {
  const rows = await requireDb()
    .select({
      ...REVIEW_FIELDS,
      handle: profile.handle,
      name: profile.name,
      picture: profile.picture,
      loginImage: user.image,
      role: STAFF_ROLE,
    })
    .from(review)
    .innerJoin(profile, eq(profile.userId, review.userId))
    .innerJoin(user, eq(user.id, review.userId))
    .leftJoin(moderator, eq(moderator.userId, review.userId))
    .leftJoin(listEntry, ownEntry)
    .where(and(eq(review.mediaId, mediaId), isNull(review.removedAt)))
    .orderBy(desc(review.createdAt), review.userId)
    .limit(pageSize)
    .offset((page - 1) * pageSize);
  return rows.map((row) => ({ ...row, picture: parsePicture(row.picture) }));
}

export async function countReviews(mediaId: number): Promise<number> {
  const [row] = await requireDb()
    .select({ count: count() })
    .from(review)
    .innerJoin(profile, eq(profile.userId, review.userId))
    .where(and(eq(review.mediaId, mediaId), isNull(review.removedAt)));
  return row.count;
}

/** Someone's newest reviews. */
export async function getReviewsBy(
  userId: string,
  limit: number,
): Promise<Review[]> {
  return requireDb()
    .select(REVIEW_FIELDS)
    .from(review)
    .leftJoin(listEntry, ownEntry)
    .where(and(eq(review.userId, userId), isNull(review.removedAt)))
    .orderBy(desc(review.createdAt), review.mediaId)
    .limit(limit);
}

export const isReview = (userId: string, mediaId: number) =>
  and(eq(review.userId, userId), eq(review.mediaId, mediaId));

export async function getOwnReview(
  userId: string,
  mediaId: number,
): Promise<(ReviewInput & { isRemoved: boolean }) | null> {
  const [row] = await requireDb()
    .select({
      body: review.body,
      hasSpoilers: review.hasSpoilers,
      isRemoved: isNotNull(review.removedAt).mapWith(Boolean),
    })
    .from(review)
    .where(isReview(userId, mediaId));
  return row ?? null;
}

/** Returns false, changing nothing, if a moderator removed it. */
export async function saveReview(
  userId: string,
  kind: MediaKind,
  mediaId: number,
  input: ReviewInput,
): Promise<boolean> {
  return requireDb().transaction(async (tx) => {
    await keepEditedReview(tx, userId, mediaId);
    const rows = await tx
      .insert(review)
      .values({ userId, kind, mediaId, ...input })
      .onConflictDoUpdate({
        target: [review.userId, review.mediaId],
        set: { ...input, updatedAt: new Date() },
        setWhere: isNull(review.removedAt),
      })
      .returning({ mediaId: review.mediaId });
    return rows.length > 0;
  });
}

/** Leaves removed reviews, or their writers could post them again. */
export async function deleteReview(userId: string, mediaId: number) {
  await requireDb().transaction(async (tx) => {
    await keepReview(tx, userId, mediaId);
    await tx
      .delete(review)
      .where(and(isReview(userId, mediaId), isNull(review.removedAt)));
  });
}
