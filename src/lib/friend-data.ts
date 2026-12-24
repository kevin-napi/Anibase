import "server-only";
import {
  and,
  count,
  desc,
  eq,
  gt,
  ilike,
  inArray,
  isNotNull,
  isNull,
  ne,
  notExists,
  or,
  sql,
} from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { getDb } from "@/db";
import {
  block,
  friendship,
  listEntry,
  profile,
  requestLog,
  user,
} from "@/db/schema";
import { REQUESTS_PER_DAY, type Friendship, type Overlap } from "./friends";
import { parsePicture, type Picture } from "./profile";
import { containing } from "./text";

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

const isBlock = (userId: string, blockedId: string) =>
  and(eq(block.userId, userId), eq(block.blockedId, blockedId));

/** The other person in a friendship or request. */
export const otherOf = (userId: string) =>
  sql`case when ${friendship.fromId} = ${userId} then ${friendship.toId} else ${friendship.fromId} end`;

export async function getFriendship(
  userId: string,
  otherId: string,
): Promise<Friendship> {
  const db = requireDb();
  const [[row], [blocked]] = await Promise.all([
    db.select().from(friendship).where(between(userId, otherId)),
    db.select().from(block).where(isBlock(userId, otherId)),
  ]);
  if (blocked) return "blocked";
  if (!row) return "none";
  if (row.acceptedAt) return "friends";
  return row.fromId === userId ? "sent" : "received";
}

type Db = NonNullable<ReturnType<typeof getDb>>;
export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

/** So that nothing can slip past a block made at the same moment. */
export function lockPair(tx: Tx, userId: string, otherId: string) {
  const pair = [userId, otherId].sort().join();
  return tx.execute(
    sql`select pg_advisory_xact_lock(hashtextextended(${pair}, 0))`,
  );
}

/** Thrown to undo a request and show why. */
export class FriendError extends Error {}

/** Counts a request, and refuses one too many. */
async function checkRequestPace(tx: Tx, userId: string) {
  // One at a time per person, so the limit can't be raced past.
  await tx.execute(
    sql`select pg_advisory_xact_lock(hashtextextended(${userId}, 0))`,
  );
  const [row] = await tx
    .select({ count: count() })
    .from(requestLog)
    .where(
      and(
        eq(requestLog.userId, userId),
        gt(requestLog.createdAt, sql`now() - interval '1 day'`),
      ),
    );
  if (row.count >= REQUESTS_PER_DAY) {
    throw new FriendError(
      `You can send ${REQUESTS_PER_DAY} friend requests a day. Try again tomorrow.`,
    );
  }
  await tx.insert(requestLog).values({ userId });
}

/**
 * Sends a request, or accepts theirs if they asked first. Returns false when
 * either has blocked the other.
 */
export async function requestFriend(userId: string, otherId: string) {
  return requireDb().transaction(async (tx) => {
    await lockPair(tx, userId, otherId);
    const blocks = await tx
      .select({ userId: block.userId })
      .from(block)
      .where(or(isBlock(userId, otherId), isBlock(otherId, userId)));
    if (blocks.length > 0) return false;
    const sent = await tx
      .insert(friendship)
      .values({ fromId: userId, toId: otherId })
      .onConflictDoNothing()
      .returning({ toId: friendship.toId });
    if (sent.length === 0) {
      await tx
        .update(friendship)
        .set({ acceptedAt: new Date(), readAt: null })
        .where(isRequest(otherId, userId));
    } else {
      await checkRequestPace(tx, userId);
    }
    return true;
  });
}

/** Also ends a friendship or a request. */
export async function blockPerson(userId: string, otherId: string) {
  await requireDb().transaction(async (tx) => {
    await lockPair(tx, userId, otherId);
    await tx
      .insert(block)
      .values({ userId, blockedId: otherId })
      .onConflictDoNothing();
    await tx.delete(friendship).where(between(userId, otherId));
  });
}

export async function unblockPerson(userId: string, otherId: string) {
  await requireDb().delete(block).where(isBlock(userId, otherId));
}

export type BlockedPerson = {
  userId: string;
  /** Null while they have no public profile. */
  handle: string | null;
  name: string | null;
};

/** Everyone this person has blocked, newest first. */
export async function getBlocked(userId: string): Promise<BlockedPerson[]> {
  return requireDb()
    .select({
      userId: block.blockedId,
      handle: profile.handle,
      name: profile.name,
    })
    .from(block)
    .leftJoin(profile, eq(profile.userId, block.blockedId))
    .where(eq(block.userId, userId))
    .orderBy(desc(block.createdAt));
}

export type FoundProfile = {
  handle: string;
  name: string;
  picture: Picture;
  /** Only used when they chose to show it. */
  loginImage: string | null;
};

export const USERS_PER_PAGE = 24;
/** Nobody looks further, and it keeps made-up page numbers cheap. */
export const MAX_USER_PAGE = 10;

/** Public profiles by name or username, with the closest matches first. */
export async function searchProfiles(
  q: string,
  page: number,
  /** Whose blocked people to leave out. */
  viewerId: string | null,
  limit = USERS_PER_PAGE,
): Promise<{ people: FoundProfile[]; total: number }> {
  const db = requireDb();
  const handle = q.replace(/^@/, "").toLowerCase();
  const text = containing(q);
  const rows = await db
    .select({
      handle: profile.handle,
      name: profile.name,
      picture: profile.picture,
      loginImage: user.image,
      total: sql`count(*) over ()`.mapWith(Number),
    })
    .from(profile)
    .innerJoin(user, eq(user.id, profile.userId))
    .where(
      and(
        or(
          ilike(profile.name, text),
          handle ? ilike(profile.handle, containing(handle)) : undefined,
        ),
        viewerId
          ? notExists(
              db
                .select({ one: sql`1` })
                .from(block)
                .where(
                  and(
                    eq(block.userId, viewerId),
                    eq(block.blockedId, profile.userId),
                  ),
                ),
            )
          : undefined,
      ),
    )
    .orderBy(
      desc(eq(profile.handle, handle)),
      desc(sql`lower(${profile.name}) = lower(${q})`),
      profile.handle,
    )
    .limit(limit)
    .offset((page - 1) * limit);
  return {
    total: rows[0]?.total ?? 0,
    people: rows.map(({ handle, name, loginImage, ...row }) => {
      const picture = parsePicture(row.picture);
      return {
        ...{ handle, name, picture },
        loginImage: picture.from === "login" ? loginImage : null,
      };
    }),
  };
}

const isRequest = (fromId: string, toId: string) =>
  and(
    eq(friendship.fromId, fromId),
    eq(friendship.toId, toId),
    isNull(friendship.acceptedAt),
  );

/** Does nothing if the request was taken back. */
export async function acceptFriend(userId: string, otherId: string) {
  await requireDb()
    .update(friendship)
    .set({ acceptedAt: new Date(), readAt: null })
    .where(isRequest(otherId, userId));
}

/** Whether they may write to each other. Callers hold the pair's lock. */
export async function areFriends(tx: Tx, userId: string, otherId: string) {
  const rows = await tx
    .select({ fromId: friendship.fromId })
    .from(friendship)
    .where(
      and(
        between(userId, otherId),
        isNotNull(friendship.acceptedAt),
        // Blocking ends a friendship too, but this must never go wrong.
        notExists(
          tx
            .select({ one: sql`1` })
            .from(block)
            .where(or(isBlock(userId, otherId), isBlock(otherId, userId))),
        ),
      ),
    );
  return rows.length > 0;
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
  friendship: Exclude<Friendship, "none" | "blocked">;
};

/**
 * Friends and open requests, newest first. People who took their profile down
 * stay hidden until they make a new one.
 */
export async function getContacts(userId: string): Promise<Contact[]> {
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
    .innerJoin(profile, eq(profile.userId, otherOf(userId)))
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
