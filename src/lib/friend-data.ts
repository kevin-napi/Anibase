import "server-only";
import {
  and,
  count,
  desc,
  eq,
  gt,
  inArray,
  isNull,
  ne,
  or,
  sql,
} from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { getDb } from "@/db";
import { friendship, listEntry, profile, user } from "@/db/schema";
import type { Friendship, Overlap } from "./friends";
import { parsePicture, type Picture } from "./profile";

// Callers must pass the id of the signed-in user, never one from the browser.

function requireDb() {
  const db = getDb();
  if (!db) throw new Error("DATABASE_URL is not set");
  return db;
}

const between = (a: string, b: string) =>
  or(
    and(eq(friendship.fromId, a), eq(friendship.toId, b)),
    and(eq(friendship.fromId, b), eq(friendship.toId, a)),
  );

export async function getFriendship(
  userId: string,
  otherId: string,
): Promise<Friendship> {
  const [row] = await requireDb()
    .select()
    .from(friendship)
    .where(between(userId, otherId));
  if (!row) return "none";
  if (row.acceptedAt) return "friends";
  return row.fromId === userId ? "sent" : "received";
}

/** Sends a request, or accepts theirs if they asked first. */
export async function requestFriend(userId: string, otherId: string) {
  const sent = await requireDb()
    .insert(friendship)
    .values({ fromId: userId, toId: otherId })
    .onConflictDoNothing()
    .returning({ toId: friendship.toId });
  if (sent.length === 0) await acceptFriend(userId, otherId);
}

/** Does nothing if the request was taken back. */
export async function acceptFriend(userId: string, otherId: string) {
  await requireDb()
    .update(friendship)
    .set({ acceptedAt: new Date() })
    .where(
      and(
        eq(friendship.fromId, otherId),
        eq(friendship.toId, userId),
        isNull(friendship.acceptedAt),
      ),
    );
}

/** Ends a friendship, declines a request or takes one back. */
export async function removeFriend(userId: string, otherId: string) {
  await requireDb().delete(friendship).where(between(userId, otherId));
}

/** Requests waiting for this person's answer. */
export async function countRequests(userId: string): Promise<number> {
  const [row] = await requireDb()
    .select({ count: count() })
    .from(friendship)
    .innerJoin(profile, eq(profile.userId, friendship.fromId))
    .where(and(eq(friendship.toId, userId), isNull(friendship.acceptedAt)));
  return row.count;
}

export type Contact = {
  userId: string;
  handle: string;
  name: string;
  picture: Picture;
  loginImage: string | null;
  showList: boolean;
  friendship: Exclude<Friendship, "none">;
};

/**
 * Friends and open requests, newest first. People who took their profile down
 * stay hidden until they make a new one.
 */
export async function getContacts(userId: string): Promise<Contact[]> {
  const other = sql`case when ${friendship.fromId} = ${userId} then ${friendship.toId} else ${friendship.fromId} end`;
  const rows = await requireDb()
    .select({
      userId: profile.userId,
      handle: profile.handle,
      name: profile.name,
      picture: profile.picture,
      loginImage: user.image,
      showList: profile.showList,
      fromId: friendship.fromId,
      acceptedAt: friendship.acceptedAt,
    })
    .from(friendship)
    .innerJoin(profile, eq(profile.userId, other))
    .innerJoin(user, eq(user.id, profile.userId))
    .where(or(eq(friendship.fromId, userId), eq(friendship.toId, userId)))
    .orderBy(desc(friendship.createdAt), profile.handle);
  return rows.map(({ fromId, acceptedAt, ...row }) => ({
    ...row,
    picture: parsePicture(row.picture),
    friendship: acceptedAt
      ? "friends"
      : fromId === userId
        ? "sent"
        : "received",
  }));
}

const yours = alias(listEntry, "yours");
const theirs = alias(listEntry, "theirs");

/** Anime someone has started, whatever became of it. */
const watched = (entry: typeof yours | typeof theirs | typeof listEntry) =>
  and(
    eq(entry.kind, "anime"),
    ne(entry.status, "planning"),
    or(eq(entry.status, "completed"), gt(entry.progress, 0)),
  );

/**
 * Compares someone's watched anime with those of others. Leave out people who
 * hide their list.
 */
export async function getOverlaps(
  userId: string,
  otherIds: string[],
): Promise<Map<string, Overlap>> {
  if (otherIds.length === 0) return new Map();
  const db = requireDb();
  const [totals, shared] = await Promise.all([
    db
      .select({ userId: listEntry.userId, count: count() })
      .from(listEntry)
      .where(
        and(
          inArray(listEntry.userId, [userId, ...otherIds]),
          watched(listEntry),
        ),
      )
      .groupBy(listEntry.userId),
    db
      .select({
        userId: theirs.userId,
        count: count(),
        // Ratings go from 1 to 10, so 9 is the furthest apart.
        agreement:
          sql`sum(coalesce(1 - abs(${yours.score} - ${theirs.score}) / 9.0, 1))`.mapWith(
            Number,
          ),
      })
      .from(yours)
      .innerJoin(theirs, eq(theirs.mediaId, yours.mediaId))
      .where(
        and(
          eq(yours.userId, userId),
          inArray(theirs.userId, otherIds),
          watched(yours),
          watched(theirs),
        ),
      )
      .groupBy(theirs.userId),
  ]);
  const total = new Map(totals.map((row) => [row.userId, row.count]));
  const common = new Map(shared.map((row) => [row.userId, row]));
  return new Map(
    otherIds.map((id) => [
      id,
      {
        yours: total.get(userId) ?? 0,
        theirs: total.get(id) ?? 0,
        shared: common.get(id)?.count ?? 0,
        agreement: common.get(id)?.agreement ?? 0,
      },
    ]),
  );
}

export type SharedAnime = {
  mediaId: number;
  yours: number | null;
  theirs: number | null;
};

/** Anime both have watched, the ones they rated highest together first. */
export async function getSharedAnime(
  userId: string,
  otherId: string,
  limit: number,
): Promise<SharedAnime[]> {
  const both = sql`${yours.score} + ${theirs.score}`;
  return requireDb()
    .select({
      mediaId: yours.mediaId,
      yours: yours.score,
      theirs: theirs.score,
    })
    .from(yours)
    .innerJoin(theirs, eq(theirs.mediaId, yours.mediaId))
    .where(
      and(
        eq(yours.userId, userId),
        eq(theirs.userId, otherId),
        watched(yours),
        watched(theirs),
      ),
    )
    .orderBy(sql`${both} desc nulls last`, yours.mediaId)
    .limit(limit);
}
