import "server-only";
import { createHmac } from "node:crypto";
import {
  and,
  arrayOverlaps,
  desc,
  eq,
  gt,
  inArray,
  isNull,
  lte,
  or,
  sql,
  type SQL,
} from "drizzle-orm";
import { getDb } from "@/db";
import { account, ban, moderator, pastLogin, profile, user } from "@/db/schema";
import type { Ban } from "./ban";

function requireDb() {
  const db = getDb();
  if (!db) throw new Error("DATABASE_URL is not set");
  return db;
}

const isActive = () => or(isNull(ban.until), gt(ban.until, new Date()));

/**
 * Stands for a login without saying whose it is, so a ban can outlast a deleted
 * account and still not keep any personal data.
 */
function loginKey(providerId: string, accountId: string) {
  const secret = process.env.BETTER_AUTH_SECRET;
  if (!secret) throw new Error("BETTER_AUTH_SECRET is not set");
  return createHmac("sha256", secret)
    .update(`ban ${providerId} ${accountId}`)
    .digest("base64url");
}

type Db = ReturnType<typeof requireDb>;
type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

/**
 * The person's logins, and every ban on them or on any of those logins, even
 * one from another account, longest first.
 */
async function findBans(db: Db | Tx, userId: string) {
  const logins = await getLogins(db, userId);
  const isTheirs = or(
    eq(ban.userId, userId),
    logins.length > 0 ? arrayOverlaps(ban.logins, logins) : undefined,
  );
  return { logins, bans: await selectBans(db, isTheirs) };
}

const selectBans = (db: Db | Tx, which: SQL | undefined) =>
  db
    .select()
    .from(ban)
    .where(which)
    .orderBy(sql`${ban.until} desc nulls first`, ban.id);

/** Someone's logins, scrambled. */
export async function getLogins(
  db: Db | Tx,
  userId: string,
): Promise<string[]> {
  const accounts = await db
    .select({ providerId: account.providerId, accountId: account.accountId })
    .from(account)
    .where(eq(account.userId, userId));
  return accounts.map((row) => loginKey(row.providerId, row.accountId));
}

/** The same, with the ones they took off their account. */
export async function getEveryLogin(
  db: Db | Tx,
  userId: string,
): Promise<string[]> {
  // First, because a login is remembered before it's taken off.
  const current = await getLogins(db, userId);
  const past = await db
    .select({ login: pastLogin.login })
    .from(pastLogin)
    .where(eq(pastLogin.userId, userId));
  return [...new Set([...current, ...past.map(({ login }) => login)])];
}

/** Before a login is taken off someone's account. */
export async function rememberLogin(
  userId: string,
  providerId: string,
  accountId: string,
) {
  await requireDb()
    .insert(pastLogin)
    .values({ userId, login: loginKey(providerId, accountId) })
    .onConflictDoNothing();
}

/** One change to bans at a time, so none works from what's out of date. */
function changeBans<T>(change: (tx: Tx) => Promise<T>): Promise<T> {
  return requireDb().transaction(async (tx) => {
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtextextended('ban', 0))`,
    );
    return change(tx);
  });
}

const isOver = ({ until }: { until: Date | null }) =>
  until !== null && until <= new Date();

/**
 * Remembers every login someone uses during a ban, and ties a ban from a
 * deleted account to their new one.
 */
async function updateBan(userId: string) {
  await changeBans(async (tx) => {
    const { logins, bans } = await findBans(tx, userId);
    const current = bans.find((row) => !isOver(row));
    if (!current) return;
    let known = [...current.logins, ...logins];
    let owner = current.userId;
    if (!owner) {
      // Nobody has two bans of their own, so the shorter one makes way.
      const [own] = await tx
        .delete(ban)
        .where(eq(ban.userId, userId))
        .returning({ logins: ban.logins });
      known = [...known, ...(own?.logins ?? [])];
      owner = userId;
    }
    await tx
      .update(ban)
      .set({ userId: owner, logins: [...new Set(known)] })
      .where(eq(ban.id, current.id));
  });
}

/**
 * Someone's ban, unless it's over. Every check looks at all their logins, so a
 * new account doesn't help, nor does moving a login to one.
 */
export async function getBan(userId: string): Promise<Ban | null> {
  const { logins, bans } = await findBans(requireDb(), userId);
  const current = bans.find((row) => !isOver(row));
  if (!current) return null;
  if (
    current.userId === null ||
    logins.some((login) => !current.logins.includes(login))
  ) {
    // They're banned either way, and the next check tries this again.
    await updateBan(userId).catch((error) =>
      console.error("Could not update a ban", error),
    );
  }
  return { reason: current.reason, until: current.until };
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
 * Bans someone, or replaces their bans, without forgetting any login those knew
 * of. Callers check for a moderator first.
 */
export async function saveBan(userId: string, { reason, until }: Ban) {
  await changeBans(async (tx) => {
    const { bans } = await findBans(tx, userId);
    const logins = await getEveryLogin(tx, userId);
    await replaceBans(tx, bans, { userId, reason, until, logins });
  });
}

/** The ban on whoever used these logins, unless it's over. */
export async function getLoginsBan(logins: string[]): Promise<Ban | null> {
  if (logins.length === 0) return null;
  const bans = await selectBans(requireDb(), arrayOverlaps(ban.logins, logins));
  const current = bans.find((row) => !isOver(row));
  return current ? { reason: current.reason, until: current.until } : null;
}

/**
 * Whether a moderator now signs in with what was once a login of this person:
 * a ban on them would hold for the moderator too.
 */
export async function sharesModeratorLogin(userId: string): Promise<boolean> {
  return areModeratorLogins(await getEveryLogin(requireDb(), userId));
}

/** Whether a moderator signs in with one of these. */
async function areModeratorLogins(logins: string[]): Promise<boolean> {
  const db = requireDb();
  const moderators = await db.select().from(moderator);
  const theirs = await Promise.all(
    moderators.map(({ userId }) => getLogins(db, userId)),
  );
  return theirs.flat().some((login) => logins.includes(login));
}

/**
 * Bans whoever used these logins, for people who deleted their account. If
 * they already have a new one, it's banned too. Replaces their bans, like
 * saveBan. Callers check for a moderator first.
 */
async function banLogins(logins: string[], { reason, until }: Ban) {
  await changeBans(async (tx) => {
    const bans = await selectBans(tx, arrayOverlaps(ban.logins, logins));
    const userId = bans.find((row) => row.userId)?.userId ?? null;
    await replaceBans(tx, bans, { userId, reason, until, logins });
  });
}

/**
 * Bans someone who deleted their account, by the logins it had. Returns what's
 * wrong, if anything. Callers check for a moderator first.
 */
export async function banLeaver(
  logins: string[],
  ban: Ban,
): Promise<string | null> {
  // Only if the account wasn't deleted by the site.
  if (logins.length === 0) {
    return "We don't know their logins, so they can't be banned.";
  }
  if (await areModeratorLogins(logins)) {
    return "They have a new account that is a moderator's. Moderators can't be banned.";
  }
  await banLogins(logins, ban);
  return null;
}

async function replaceBans(
  tx: Tx,
  bans: { id: number; logins: string[] }[],
  { logins, ...values }: typeof ban.$inferInsert,
) {
  const known = bans.flatMap((row) => row.logins);
  await removeBans(tx, bans);
  await tx
    .insert(ban)
    .values({ ...values, logins: [...new Set([...known, ...logins])] });
}

/** Lifts every ban that applies to someone. */
export async function deleteBan(userId: string) {
  await changeBans(async (tx) => {
    await removeBans(tx, (await findBans(tx, userId)).bans);
  });
}

async function removeBans(tx: Tx, bans: { id: number }[]) {
  if (bans.length === 0) return;
  await tx.delete(ban).where(
    inArray(
      ban.id,
      bans.map(({ id }) => id),
    ),
  );
}

/**
 * Called for every login that's added, so that a ban knows of it even if it's
 * taken off again. Never keeps anyone from signing in.
 */
export async function followBan(userId: string) {
  try {
    // What's over needn't be remembered once the account is gone.
    await requireDb()
      .delete(ban)
      .where(and(isNull(ban.userId), lte(ban.until, new Date())));
    await getBan(userId);
  } catch (error) {
    console.error("Could not look for a ban", error);
  }
}
