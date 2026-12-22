import "server-only";
import { createHmac } from "node:crypto";
import { and, desc, eq, gt, isNull, lte, or, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { account, ban, moderator, profile, user } from "@/db/schema";
import type { Ban } from "./ban";

function requireDb() {
  const db = getDb();
  if (!db) throw new Error("DATABASE_URL is not set");
  return db;
}

const isActive = () => or(isNull(ban.until), gt(ban.until, new Date()));

/** Someone's ban, unless it's over. */
export async function getBan(userId: string): Promise<Ban | null> {
  const [row] = await requireDb()
    .select({ reason: ban.reason, until: ban.until })
    .from(ban)
    .where(and(eq(ban.userId, userId), isActive()));
  return row ?? null;
}

export type BannedPerson = Ban & {
  userId: string;
  /** Null without a public profile. */
  handle: string | null;
  name: string | null;
};

/** Everyone who's banned now, newest first. */
export async function getBannedPeople(limit: number): Promise<BannedPerson[]> {
  return requireDb()
    .select({
      userId: user.id,
      reason: ban.reason,
      until: ban.until,
      handle: profile.handle,
      name: profile.name,
    })
    .from(ban)
    .innerJoin(user, eq(user.id, ban.userId))
    .leftJoin(profile, eq(profile.userId, ban.userId))
    .where(isActive())
    .orderBy(desc(ban.createdAt))
    .limit(limit);
}

/** Who a moderator is about to ban. */
export async function getPerson(userId: string) {
  const [row] = await requireDb()
    .select({
      handle: profile.handle,
      name: profile.name,
      isModerator: sql`${moderator.userId} is not null`.mapWith(Boolean),
    })
    .from(user)
    .leftJoin(profile, eq(profile.userId, user.id))
    .leftJoin(moderator, eq(moderator.userId, user.id))
    .where(eq(user.id, userId));
  return row ?? null;
}

/**
 * Stands for a login without saying whose it is, so a ban can outlast a deleted
 * account and still not keep any personal data.
 */
const loginKey = (providerId: string, accountId: string) =>
  createHmac("sha256", process.env.BETTER_AUTH_SECRET ?? "")
    .update(`ban ${providerId} ${accountId}`)
    .digest("base64url");

/** Bans someone, or replaces their ban. Callers check for a moderator first. */
export async function saveBan(userId: string, { reason, until }: Ban) {
  const db = requireDb();
  const accounts = await db
    .select({ providerId: account.providerId, accountId: account.accountId })
    .from(account)
    .where(eq(account.userId, userId));
  const values = {
    reason,
    until,
    logins: accounts.map((row) => loginKey(row.providerId, row.accountId)),
    createdAt: new Date(),
  };
  await db
    .insert(ban)
    .values({ userId, ...values })
    .onConflictDoUpdate({ target: ban.userId, set: values });
}

export async function deleteBan(userId: string) {
  await requireDb().delete(ban).where(eq(ban.userId, userId));
}

/**
 * Called for every login that's added. Someone who deletes their account and
 * signs up again is still banned, and logins added during a ban count too.
 */
export async function followBan(
  userId: string,
  providerId: string,
  accountId: string,
) {
  const db = requireDb();
  const key = loginKey(providerId, accountId);
  // What's over needn't be remembered.
  await db
    .delete(ban)
    .where(and(isNull(ban.userId), lte(ban.until, new Date())));
  const added = await db
    .update(ban)
    .set({ logins: sql`array_append(${ban.logins}, ${key})` })
    .where(and(eq(ban.userId, userId), isActive()))
    .returning({ id: ban.id });
  if (added.length > 0) return;
  // A finished ban would be in the way of the one that follows.
  await db
    .delete(ban)
    .where(and(eq(ban.userId, userId), lte(ban.until, new Date())));
  const [old] = await db
    .select({ id: ban.id })
    .from(ban)
    .where(
      and(isNull(ban.userId), sql`${key} = any(${ban.logins})`, isActive()),
    )
    .orderBy(sql`${ban.until} desc nulls first`)
    .limit(1);
  if (old) await db.update(ban).set({ userId }).where(eq(ban.id, old.id));
}
