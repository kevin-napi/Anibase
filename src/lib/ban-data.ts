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
import type { Ban, CurrentBan } from "./ban";
import { canMute, isGivenRole, STAFF_ROLE, type StaffRole } from "./staff";

function requireDb() {
  const db = getDb();
  if (!db) throw new Error("DATABASE_URL is not set");
  return db;
}

export const isActive = () => or(isNull(ban.until), gt(ban.until, new Date()));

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
export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

/**
 * The person's logins, and every ban on them or on any of those logins, even
 * one from another account, longest first.
 */
export async function findBans(db: Db | Tx, userId: string) {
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

/**
 * One change to bans or to the team at a time, so none works from what's out of
 * date.
 */
export function changeBans<T>(change: (tx: Tx) => Promise<T>): Promise<T> {
  return requireDb().transaction(async (tx) => {
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtextextended('ban', 0))`,
    );
    return change(tx);
  });
}

export const isOver = ({ until }: { until: Date | null }) =>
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
export async function getBan(userId: string): Promise<CurrentBan | null> {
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
  return toBan(current);
}

const toBan = ({ reason, until, isMute }: CurrentBan): CurrentBan => ({
  reason,
  until,
  isMute,
});

export type BannedPerson = CurrentBan & {
  userId: string;
  /** Null without a public profile. */
  handle: string | null;
  name: string | null;
  role: StaffRole | null;
};

/** Everyone who's banned or muted now, newest first. */
export async function getBannedPeople(limit: number): Promise<BannedPerson[]> {
  return requireDb()
    .select({
      userId: user.id,
      reason: ban.reason,
      until: ban.until,
      isMute: ban.isMute,
      handle: profile.handle,
      name: profile.name,
      role: STAFF_ROLE,
    })
    .from(ban)
    .innerJoin(user, eq(user.id, ban.userId))
    .leftJoin(profile, eq(profile.userId, ban.userId))
    .leftJoin(moderator, eq(moderator.userId, ban.userId))
    .where(isActive())
    .orderBy(desc(ban.createdAt))
    .limit(limit);
}

/** Who a moderator is about to ban or mute. */
export async function getPerson(userId: string) {
  const [row] = await requireDb()
    .select({
      handle: profile.handle,
      name: profile.name,
      role: STAFF_ROLE,
    })
    .from(user)
    .leftJoin(profile, eq(profile.userId, user.id))
    .leftJoin(moderator, eq(moderator.userId, user.id))
    .where(eq(user.id, userId));
  return row ?? null;
}

/** Everyone on the team, with the logins they have now. */
async function getTeam(tx: Tx) {
  const rows = await tx
    .select({
      userId: moderator.userId,
      role: sql<StaffRole>`${STAFF_ROLE}`,
      providerId: account.providerId,
      accountId: account.accountId,
    })
    .from(moderator)
    .leftJoin(account, eq(account.userId, moderator.userId));
  const team = Map.groupBy(rows, ({ userId }) => userId);
  return [...team].map(([userId, theirs]) => ({
    userId,
    role: theirs[0].role,
    logins: theirs.flatMap(({ providerId, accountId }) =>
      providerId && accountId ? loginKey(providerId, accountId) : [],
    ),
  }));
}
type Member = Awaited<ReturnType<typeof getTeam>>[number];
type BanRow = typeof ban.$inferSelect;

/** Who on the team these bans hold for, or a new one on these logins would. */
function reachedBy(team: Member[], bans: BanRow[], logins: string[] = []) {
  const known = new Set([...logins, ...bans.flatMap((row) => row.logins)]);
  return team.filter(
    (member) =>
      bans.some(({ userId }) => userId === member.userId) ||
      member.logins.some((login) => known.has(login)),
  );
}

/** Why someone can't mute staff or lift that, or null if they can. */
async function refuseMuting(tx: Tx, team: Member[], actorId: string) {
  const role = team.find(({ userId }) => userId === actorId)?.role;
  if (!canMute(role, false)) {
    return "Only admins and owners can do that to staff.";
  }
  // Not getBan, which would wait for this change to be done.
  const { bans } = await findBans(tx, actorId);
  return canMute(
    role,
    bans.some((row) => !isOver(row)),
  )
    ? null
    : "You can't do that while you're muted yourself.";
}

/**
 * Bans someone, or replaces their bans, without forgetting any login those knew
 * of. Returns what's wrong, if anything: never bans staff, also not through a
 * login, nor replaces a mute of theirs that way. Callers check for a moderator
 * first.
 */
export async function saveBan(
  userId: string,
  { reason, until }: Ban,
): Promise<string | null> {
  return changeBans(async (tx) => {
    const { bans } = await findBans(tx, userId);
    const logins = await getEveryLogin(tx, userId);
    const team = await getTeam(tx);
    if (team.some((member) => member.userId === userId)) {
      return "Staff can't be banned, only muted.";
    }
    if (reachedBy(team, bans, logins).length > 0) {
      return "A moderator now uses a login of this account, so they'd be banned too.";
    }
    await replaceBans(tx, bans, { userId, reason, until, logins });
    return null;
  });
}

/**
 * Mutes an admin or moderator, or replaces their mute. Returns what's wrong, if
 * anything. Checks everyone's roles itself, as those can change meanwhile.
 */
export async function saveMute(
  actorId: string,
  userId: string,
  { reason, until }: Ban,
): Promise<string | null> {
  return changeBans(async (tx) => {
    const team = await getTeam(tx);
    const refusal = await refuseMuting(tx, team, actorId);
    if (refusal) return refusal;
    if (userId === actorId) return "You can't mute yourself.";
    const role = team.find((member) => member.userId === userId)?.role;
    if (!role) {
      return "They aren't staff any more. Reload the page to ban them instead.";
    }
    if (!isGivenRole(role)) return "Owners can't be muted.";
    const { bans } = await findBans(tx, userId);
    const logins = await getEveryLogin(tx, userId);
    const reached = reachedBy(team, bans, logins);
    if (reached.some((member) => member.userId !== userId)) {
      return "Someone else on the team now uses a login of this account, so they'd be muted too.";
    }
    // A mute is short, and would take the place of someone else's long ban.
    if (bans.some((row) => !row.isMute && !isOver(row))) {
      return "One of their logins is banned. Lift that ban first.";
    }
    await replaceBans(tx, bans, {
      ...{ userId, reason, until, logins },
      isMute: true,
    });
    return null;
  });
}

/** The ban on whoever used these logins, unless it's over. */
export async function getLoginsBan(
  logins: string[],
): Promise<CurrentBan | null> {
  if (logins.length === 0) return null;
  const bans = await selectBans(requireDb(), arrayOverlaps(ban.logins, logins));
  const current = bans.find((row) => !isOver(row));
  return current ? toBan(current) : null;
}

/** The same for a single login, also one that was taken off its account. */
export const getLoginBan = (providerId: string, accountId: string) =>
  getLoginsBan([loginKey(providerId, accountId)]);

/**
 * Bans someone who deleted their account, by the logins it had. If they already
 * have a new one, it's banned too. Replaces their bans, like saveBan. Returns
 * what's wrong, if anything. Callers check for a moderator first.
 */
export async function banLeaver(
  logins: string[],
  { reason, until }: Ban,
): Promise<string | null> {
  // Only if the account wasn't deleted by the site.
  if (logins.length === 0) {
    return "We don't know their logins, so they can't be banned.";
  }
  return changeBans(async (tx) => {
    const bans = await selectBans(tx, arrayOverlaps(ban.logins, logins));
    if (reachedBy(await getTeam(tx), bans, logins).length > 0) {
      return "They have a new account that is a moderator's. Moderators can't be banned.";
    }
    const userId = bans.find((row) => row.userId)?.userId ?? null;
    await replaceBans(tx, bans, { userId, reason, until, logins });
    return null;
  });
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

/**
 * Lifts every ban and mute that applies to someone. Returns what's wrong, if
 * anything: what holds for staff takes someone who can mute them. That's also
 * how a muted moderator would lift their own through another account. Callers
 * check for a moderator first.
 */
export async function deleteBan(
  actorId: string,
  userId: string,
): Promise<string | null> {
  return changeBans(async (tx) => {
    const { bans } = await findBans(tx, userId);
    const team = await getTeam(tx);
    const active = bans.filter((row) => !isOver(row));
    if (reachedBy(team, active).length > 0) {
      const refusal = await refuseMuting(tx, team, actorId);
      if (refusal) return refusal;
    }
    await removeBans(tx, bans);
    return null;
  });
}

/**
 * Why someone can't decide on a report or a removal, or null if they can. Staff
 * who are muted could bring back what they wrote themselves.
 */
export async function refuseOwnCase(
  userId: string,
  writerId: string | null | undefined,
): Promise<string | null> {
  return userId === writerId && (await getBan(userId))
    ? "While you're muted, someone else has to decide on what you wrote."
    : null;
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
