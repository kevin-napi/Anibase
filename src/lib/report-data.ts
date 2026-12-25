import "server-only";
import {
  and,
  count,
  countDistinct,
  desc,
  eq,
  isNotNull,
  isNull,
  lt,
  min,
  ne,
  sql,
} from "drizzle-orm";
import { getDb } from "@/db";
import {
  listEntry,
  moderator,
  profile,
  review,
  reviewReport,
} from "@/db/schema";
import { checkReportPace, logReport, countReportedPosts } from "./forum-data";
import { countKeptPosts } from "./kept-data";
import { countReportedMessages } from "./message-data";
import type { ReportReason } from "./review";
import { isReview, ownEntry, REVIEW_FIELDS, type Review } from "./review-data";
import { STAFF_ROLE, type StaffRole } from "./staff";

function requireDb() {
  const db = getDb();
  if (!db) throw new Error("DATABASE_URL is not set");
  return db;
}

/** Null for people who aren't staff. */
export async function getStaffRole(userId: string): Promise<StaffRole | null> {
  const [row] = await requireDb()
    .select({ role: STAFF_ROLE })
    .from(moderator)
    .where(eq(moderator.userId, userId));
  return row?.role ?? null;
}

/** Owners and admins are moderators too. */
export const isModerator = async (userId: string): Promise<boolean> =>
  (await getStaffRole(userId)) !== null;

/** Does nothing if the review is gone or is the reporter's own. */
export async function reportReview(
  reporterId: string,
  handle: string,
  mediaId: number,
  reason: ReportReason,
) {
  await requireDb().transaction(async (tx) => {
    // Its writer can't delete it until this is done.
    const [target] = await tx
      .select({ userId: review.userId, updatedAt: review.updatedAt })
      .from(review)
      .innerJoin(profile, eq(profile.userId, review.userId))
      .where(
        and(
          eq(profile.handle, handle),
          eq(review.mediaId, mediaId),
          isNull(review.removedAt),
          ne(review.userId, reporterId),
        ),
      )
      .for("key share", { of: review });
    if (!target) return;
    await checkReportPace(tx, reporterId);
    const saved = await tx
      .insert(reviewReport)
      .values({
        reporterId,
        userId: target.userId,
        mediaId,
        reason,
        createdAt: new Date(),
      })
      .onConflictDoUpdate({
        target: [
          reviewReport.userId,
          reviewReport.mediaId,
          reviewReport.reporterId,
        ],
        set: { reason, createdAt: new Date(), resolvedAt: null },
        // Only once more for each version of the review.
        setWhere: lt(
          sql`coalesce(${reviewReport.resolvedAt}, ${reviewReport.createdAt})`,
          target.updatedAt,
        ),
      })
      .returning({ mediaId: reviewReport.mediaId });
    if (saved.length > 0) await logReport(tx, reporterId);
  });
}

const ofReview = and(
  eq(reviewReport.userId, review.userId),
  eq(reviewReport.mediaId, review.mediaId),
);

/** How many reviews, posts and messages wait for a decision; null for non-moderators. */
export async function countOpenReports(userId: string): Promise<number | null> {
  if (!(await isModerator(userId))) return null;
  const [row] = await requireDb()
    .select({
      count: countDistinct(
        sql`(${reviewReport.userId}, ${reviewReport.mediaId})`,
      ),
    })
    .from(reviewReport)
    .innerJoin(review, ofReview)
    .where(and(isNull(reviewReport.resolvedAt), isNull(review.removedAt)));
  const [posts, messages, kept] = await Promise.all([
    countReportedPosts(),
    countReportedMessages(),
    countKeptPosts(),
  ]);
  return row.count + posts + messages + kept;
}

export type ModeratedReview = Review & {
  userId: string;
  /** Null for a writer who took their profile down. */
  handle: string | null;
  name: string | null;
};

const MODERATED_FIELDS = {
  ...REVIEW_FIELDS,
  userId: review.userId,
  handle: profile.handle,
  name: profile.name,
};

export type ReportedReview = ModeratedReview & {
  reasons: { reason: ReportReason; count: number }[];
};

/** Reviews with open reports, longest waiting first. */
export async function getReportedReviews(
  limit: number,
): Promise<ReportedReview[]> {
  const db = requireDb();
  const waiting = db
    .select({
      userId: reviewReport.userId,
      mediaId: reviewReport.mediaId,
      since: min(reviewReport.createdAt).as("since"),
    })
    .from(reviewReport)
    .where(isNull(reviewReport.resolvedAt))
    .groupBy(reviewReport.userId, reviewReport.mediaId)
    .as("waiting");
  const [reviews, reasons] = await Promise.all([
    db
      .select(MODERATED_FIELDS)
      .from(review)
      .innerJoin(
        waiting,
        and(
          eq(waiting.userId, review.userId),
          eq(waiting.mediaId, review.mediaId),
        ),
      )
      .leftJoin(profile, eq(profile.userId, review.userId))
      .leftJoin(listEntry, ownEntry)
      .where(isNull(review.removedAt))
      .orderBy(waiting.since)
      .limit(limit),
    db
      .select({
        userId: reviewReport.userId,
        mediaId: reviewReport.mediaId,
        reason: reviewReport.reason,
        count: count(),
      })
      .from(reviewReport)
      .where(isNull(reviewReport.resolvedAt))
      .groupBy(reviewReport.userId, reviewReport.mediaId, reviewReport.reason)
      .orderBy(reviewReport.reason),
  ]);
  return reviews.map((item) => ({
    ...item,
    reasons: reasons.filter(
      ({ userId, mediaId }) =>
        userId === item.userId && mediaId === item.mediaId,
    ),
  }));
}

/** Most recently removed first. */
export async function getRemovedReviews(
  limit: number,
): Promise<ModeratedReview[]> {
  return requireDb()
    .select(MODERATED_FIELDS)
    .from(review)
    .leftJoin(profile, eq(profile.userId, review.userId))
    .leftJoin(listEntry, ownEntry)
    .where(isNotNull(review.removedAt))
    .orderBy(desc(review.removedAt))
    .limit(limit);
}

export const DECISIONS = ["keep", "spoilers", "remove", "restore"] as const;
export type Decision = (typeof DECISIONS)[number];

function changeFor(decision: Decision) {
  switch (decision) {
    case "keep":
      return null;
    case "spoilers":
      return { hasSpoilers: true };
    case "remove":
      return { removedAt: new Date() };
    case "restore":
      return { removedAt: null };
  }
}

/** Settles a review's open reports. Callers check for a moderator first. */
export async function decide(
  userId: string,
  mediaId: number,
  decision: Decision,
) {
  await requireDb().transaction(async (tx) => {
    const change = changeFor(decision);
    if (change) {
      await tx.update(review).set(change).where(isReview(userId, mediaId));
    }
    await tx
      .update(reviewReport)
      .set({ resolvedAt: new Date() })
      .where(
        and(
          eq(reviewReport.userId, userId),
          eq(reviewReport.mediaId, mediaId),
          isNull(reviewReport.resolvedAt),
        ),
      );
  });
}
