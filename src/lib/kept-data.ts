import "server-only";
import {
  and,
  arrayOverlaps,
  eq,
  getTableColumns,
  gte,
  inArray,
  isNull,
  max,
  min,
  or,
  sql,
  sum,
} from "drizzle-orm";
import { getDb } from "@/db";
import {
  image,
  keptImage,
  keptPost,
  poll,
  pollOption,
  post,
  postReport,
  profile,
  review,
  reviewReport,
  topic,
} from "@/db/schema";
import type { Ban, CurrentBan } from "./ban";
import { banLeaver, getEveryLogin, getLoginsBan } from "./ban-data";
import type { ReportReason } from "./review";
import type { MediaKind } from "./types";

// Copies of forum posts and reviews that their writer changed or deleted while a
// report was open, so that nobody gets out of a report that way. For messages, see
// keepReportedMessages in message-data.ts.

type Db = NonNullable<ReturnType<typeof getDb>>;
type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

function requireDb() {
  const db = getDb();
  if (!db) throw new Error("DATABASE_URL is not set");
  return db;
}

/** Copies share the database's space with everything else. */
const MAX_IMAGE_BYTES = 150 * 1024 * 1024;
/** So that one person can't use all of it, also not with new accounts. */
const MAX_IMAGE_BYTES_EACH = 30 * 1024 * 1024;

/** Every reason someone gave, so the same one can be in there several times. */
const reasonsOf = (
  column: typeof postReport.reason | typeof reviewReport.reason,
) => sql<ReportReason[]>`array_agg(${column}::text order by ${column})`;

/** What to copy: all of someone's or only one, and whether it's for an edit. */
type Which = { only?: number; isEdit?: boolean };

/** Copies a post's pictures, unless they've used up their room. */
async function copyImages(
  tx: Tx,
  userId: string,
  postId: number,
  keptPostId: number,
) {
  // One at a time, so the limits can't be raced past.
  await tx.execute(
    sql`select pg_advisory_xact_lock(hashtextextended('kept images', 0))`,
  );
  const size = sum(keptImage.size).mapWith(Number);
  const [total] = await tx.select({ size }).from(keptImage);
  const logins = await getEveryLogin(tx, userId);
  const [own] = await tx
    .select({ size })
    .from(keptImage)
    .innerJoin(keptPost, eq(keptPost.id, keptImage.keptPostId))
    .where(
      or(
        eq(keptPost.userId, userId),
        logins.length > 0 ? arrayOverlaps(keptPost.logins, logins) : undefined,
      ),
    );
  const [added] = await tx
    .select({ size: sum(image.size).mapWith(Number) })
    .from(image)
    .where(eq(image.postId, postId));
  if (
    (total.size ?? 0) + added.size > MAX_IMAGE_BYTES ||
    (own.size ?? 0) + added.size > MAX_IMAGE_BYTES_EACH
  ) {
    console.error("No room to keep the pictures of a reported post");
    return;
  }
  await tx.execute(sql`
    insert into ${keptImage}
      (id, kept_post_id, position, type, width, height, size, data, created_at)
    select id, ${keptPostId}, position, type, width, height, size, data, created_at
    from ${image} where ${image.postId} = ${postId}`);
}

/**
 * Copies someone's posts that have an open report, with their pictures. Returns
 * their ids. The posts must be locked, so that no report comes in before they're
 * changed or deleted.
 */
async function copyPosts(
  tx: Tx,
  userId: string,
  { only, isEdit = false }: Which = {},
): Promise<number[]> {
  const rows = await tx
    .select({
      postId: post.id,
      topicId: post.topicId,
      topicTitle: topic.title,
      isOpening: post.isOpening,
      body: post.body,
      pictures: sql<number>`(select count(*)::int from ${image} where ${image.postId} = ${post.id})`,
      reasons: reasonsOf(postReport.reason),
      reportedAt: min(postReport.createdAt),
    })
    .from(postReport)
    .innerJoin(post, eq(post.id, postReport.postId))
    .innerJoin(topic, eq(topic.id, post.topicId))
    .where(
      and(
        eq(post.userId, userId),
        only === undefined ? undefined : eq(post.id, only),
        isNull(post.removedAt),
        isNull(postReport.resolvedAt),
      ),
    )
    .groupBy(post.id, topic.title)
    // Before an edit, only a version that was reported: not every step after.
    .having(
      isEdit
        ? gte(
            max(postReport.createdAt),
            sql`coalesce(${post.editedAt}, ${post.createdAt})`,
          )
        : undefined,
    );
  for (const { postId, topicId, reportedAt, ...row } of rows) {
    const [kept] = await tx
      .insert(keptPost)
      .values({
        ...row,
        poll: row.isOpening ? await getPollText(tx, topicId) : [],
        userId,
        isEdit,
        reportedAt: reportedAt!,
      })
      .returning({ id: keptPost.id });
    if (row.pictures > 0) await copyImages(tx, userId, postId, kept.id);
  }
  return rows.map(({ postId }) => postId);
}

/** The question, then the options. Empty without a poll. */
async function getPollText(tx: Tx, topicId: number): Promise<string[]> {
  const rows = await tx
    .select({ question: poll.question, option: pollOption.text })
    .from(poll)
    .innerJoin(pollOption, eq(pollOption.topicId, poll.topicId))
    .where(eq(poll.topicId, topicId))
    .orderBy(pollOption.position);
  if (rows.length === 0) return [];
  return [rows[0].question, ...rows.map(({ option }) => option)];
}

/** The same for reviews. Returns what they were about. */
async function copyReviews(
  tx: Tx,
  userId: string,
  { only, isEdit = false }: Which = {},
): Promise<number[]> {
  const rows = await tx
    .select({
      mediaId: review.mediaId,
      kind: review.kind,
      body: review.body,
      reasons: reasonsOf(reviewReport.reason),
      reportedAt: min(reviewReport.createdAt),
    })
    .from(reviewReport)
    .innerJoin(
      review,
      and(
        eq(review.userId, reviewReport.userId),
        eq(review.mediaId, reviewReport.mediaId),
      ),
    )
    .where(
      and(
        eq(review.userId, userId),
        only === undefined ? undefined : eq(review.mediaId, only),
        isNull(review.removedAt),
        isNull(reviewReport.resolvedAt),
      ),
    )
    .groupBy(review.userId, review.mediaId)
    .having(
      isEdit ? gte(max(reviewReport.createdAt), review.updatedAt) : undefined,
    );
  if (rows.length > 0) {
    await tx.insert(keptPost).values(
      rows.map((row) => ({
        ...row,
        userId,
        isEdit,
        reportedAt: row.reportedAt!,
      })),
    );
  }
  return rows.map(({ mediaId }) => mediaId);
}

/**
 * Before someone deletes a post of theirs, in the same transaction, which has
 * locked it.
 */
export async function keepPost(tx: Tx, userId: string, postId: number) {
  await copyPosts(tx, userId, { only: postId });
}

/** The same before an edit of it, or of the title of its topic. */
export async function keepEditedPost(tx: Tx, userId: string, postId: number) {
  await copyPosts(tx, userId, { only: postId, isEdit: true });
}

const lockReview = (tx: Tx, userId: string, mediaId: number) =>
  tx
    .select({ mediaId: review.mediaId })
    .from(review)
    .where(and(eq(review.userId, userId), eq(review.mediaId, mediaId)))
    .for("update");

/** Before someone deletes a review of theirs, in the same transaction. */
export async function keepReview(tx: Tx, userId: string, mediaId: number) {
  await lockReview(tx, userId, mediaId);
  await copyReviews(tx, userId, { only: mediaId });
}

/** The same before they save another version. There may not be one yet. */
export async function keepEditedReview(
  tx: Tx,
  userId: string,
  mediaId: number,
) {
  await lockReview(tx, userId, mediaId);
  await copyReviews(tx, userId, { only: mediaId, isEdit: true });
}

/**
 * Before someone's account is deleted. Reported posts and reviews go right
 * away: should deleting the account fail after all, they aren't there twice.
 */
export async function keepReportedPosts(userId: string) {
  await requireDb().transaction(async (tx) => {
    const logins = await getEveryLogin(tx, userId);
    await tx
      .select({ id: post.id })
      .from(post)
      .where(eq(post.userId, userId))
      .for("update");
    await tx
      .select({ mediaId: review.mediaId })
      .from(review)
      .where(eq(review.userId, userId))
      .for("update");
    const posts = await copyPosts(tx, userId);
    const reviews = await copyReviews(tx, userId);
    if (posts.length > 0) {
      await tx.delete(post).where(inArray(post.id, posts));
    }
    if (reviews.length > 0) {
      await tx
        .delete(review)
        .where(
          and(eq(review.userId, userId), inArray(review.mediaId, reviews)),
        );
    }
    // Also for what was kept earlier, when they deleted a single post.
    const [own] = await tx
      .select({ name: profile.name })
      .from(profile)
      .where(eq(profile.userId, userId));
    await tx
      .update(keptPost)
      .set({ logins, name: own?.name ?? null })
      .where(eq(keptPost.userId, userId));
  });
}

export type KeptPost = {
  id: number;
  /** Who wrote it. Null once they deleted their account. */
  userId: string | null;
  handle: string | null;
  name: string | null;
  /** It's from before an edit, so the post itself may still be there. */
  isEdit: boolean;
  /** The topic a forum post was in. */
  topicTitle: string | null;
  isOpening: boolean;
  /** The question of an opening post's poll, then its options. */
  poll: string[];
  /** How many it had, kept or not. */
  pictures: number;
  /** What a review was about. */
  kind: MediaKind | null;
  mediaId: number | null;
  body: string;
  reasons: ReportReason[];
};

const { logins, reportedAt, ...columns } = getTableColumns(keptPost);
const KEPT_FIELDS = {
  ...columns,
  handle: profile.handle,
  name: sql<
    string | null
  >`case when ${keptPost.userId} is null then ${keptPost.name} else ${profile.name} end`,
};

export type KeptImage = { id: string; width: number; height: number };

/** Longest waiting first. Callers check for a moderator first. */
export async function getKeptPosts(
  limit: number,
): Promise<(KeptPost & { images: KeptImage[] })[]> {
  const db = requireDb();
  const rows = await db
    .select(KEPT_FIELDS)
    .from(keptPost)
    .leftJoin(profile, eq(profile.userId, keptPost.userId))
    .orderBy(reportedAt, keptPost.id)
    .limit(limit);
  if (rows.length === 0) return [];
  const images = await db
    .select({
      keptPostId: keptImage.keptPostId,
      id: keptImage.id,
      width: keptImage.width,
      height: keptImage.height,
    })
    .from(keptImage)
    .where(
      inArray(
        keptImage.keptPostId,
        rows.map(({ id }) => id),
      ),
    )
    .orderBy(keptImage.position);
  return rows.map((row) => ({
    ...row,
    images: images.filter(({ keptPostId }) => keptPostId === row.id),
  }));
}

export const countKeptPosts = (): Promise<number> =>
  requireDb().$count(keptPost);

/** Callers check for a moderator first. */
export async function getKeptPost(id: number): Promise<KeptPost | null> {
  const [row] = await requireDb()
    .select(KEPT_FIELDS)
    .from(keptPost)
    .leftJoin(profile, eq(profile.userId, keptPost.userId))
    .where(eq(keptPost.id, id));
  return row ?? null;
}

/** A picture of a kept post. Only moderators may see these. */
export async function getKeptImage(id: string) {
  const [row] = await requireDb()
    .select({ type: keptImage.type, data: keptImage.data })
    .from(keptImage)
    .where(eq(keptImage.id, id))
    .limit(1);
  return row ?? null;
}

/** Null if the post isn't there, or its writer still has their account. */
async function getWriterLogins(id: number): Promise<string[] | null> {
  const [row] = await requireDb()
    .select({ logins })
    .from(keptPost)
    .where(and(eq(keptPost.id, id), isNull(keptPost.userId)));
  return row?.logins ?? null;
}

/** The ban on whoever wrote a kept post and deleted their account. */
export async function getPostWriterBan(id: number): Promise<CurrentBan | null> {
  return getLoginsBan((await getWriterLogins(id)) ?? []);
}

/**
 * Bans whoever wrote a kept post and deleted their account. Returns what's
 * wrong, if anything. Callers check for a moderator first.
 */
export async function banPostWriter(
  id: number,
  ban: Ban,
): Promise<string | null> {
  const known = await getWriterLogins(id);
  if (!known) return "That post isn't here anymore.";
  return banLeaver(known, ban);
}

/** Once a moderator is done with it. Callers check for one first. */
export async function forgetKeptPost(id: number) {
  await requireDb().delete(keptPost).where(eq(keptPost.id, id));
}
