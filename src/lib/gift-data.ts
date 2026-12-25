import "server-only";
import { and, desc, eq, gte, lt, notInArray, or, sql, sum } from "drizzle-orm";
import { getDb } from "@/db";
import { account, botLog, gift, moderator } from "@/db/schema";
import { getCharactersByIds, searchCharacters } from "./anilist";
import type { CurrentBan } from "./ban";
import { findBans, getBan, getLoginBan, isOver } from "./ban-data";
import {
  CARD_MINUTES,
  DAILY_LIMITS,
  type BoxesGift,
  type Caller,
  type CardGift,
  type GiftKind,
  type LogEntry,
  type LogResult,
  type Refusal,
  type Refused,
  type Repeat,
} from "./gifts";
import { boxDay, type Candidate, type Rarity } from "./loot";
import { addPickedCard, type Transaction } from "./loot-data";
import { canGive, STAFF_ROLE, type StaffRole } from "./staff";

// What Shasho's commands do to the database. Callers must have checked that the
// request comes from Discord, and from our own server.

function requireDb() {
  const db = getDb();
  if (!db) throw new Error("DATABASE_URL is not set");
  return db;
}
type Db = ReturnType<typeof requireDb>;

async function findUserId(
  db: Db | Transaction,
  discordId: string,
): Promise<string | null> {
  const [row] = await db
    .select({ userId: account.userId })
    .from(account)
    .where(
      and(eq(account.providerId, "discord"), eq(account.accountId, discordId)),
    );
  return row?.userId ?? null;
}

async function getRole(
  db: Db | Transaction,
  userId: string | null,
): Promise<StaffRole | null> {
  if (!userId) return null;
  const [row] = await db
    .select({ role: STAFF_ROLE })
    .from(moderator)
    .where(eq(moderator.userId, userId));
  return row?.role ?? null;
}

/** Also finds the ban of someone who took their Discord login off. */
async function findBan(discordId: string): Promise<CurrentBan | null> {
  const userId = await findUserId(requireDb(), discordId);
  return (
    (userId && (await getBan(userId))) ||
    (await getLoginBan("discord", discordId))
  );
}

/** Whether someone is muted or banned on the site. */
export const isMuted = async (discordId: string): Promise<boolean> =>
  (await findBan(discordId)) !== null;

type GiftBans = { isGiverMuted: boolean; ofReceiver: CurrentBan | null };

/** Looked up before judge, which holds on to its place in line meanwhile. */
async function findGiftBans(
  { discordId }: Caller,
  receiver: string,
): Promise<GiftBans> {
  const [isGiverMuted, ofReceiver] = await Promise.all([
    isMuted(discordId),
    findBan(receiver),
  ]);
  return { isGiverMuted, ofReceiver };
}

/** How many of these someone gave since midnight UTC. */
async function countGiven(tx: Transaction, userId: string, kind: GiftKind) {
  const [row] = await tx
    .select({ total: sum(botLog.amount).mapWith(Number) })
    .from(botLog)
    .where(
      and(
        eq(botLog.actorUserId, userId),
        eq(botLog.command, `gift ${kind}`),
        eq(botLog.result, "given"),
        gte(botLog.createdAt, sql`date_trunc('day', now(), 'UTC')`),
      ),
    );
  return row.total ?? 0;
}

type Verdict = {
  actorId: string | null;
  receiverId: string | null;
  refusal: Refusal | null;
  left: number;
};

/** Decides whether someone may give this. Their gifts take turns from here. */
async function judge(
  tx: Transaction,
  caller: string,
  receiver: string,
  kind: GiftKind,
  amount: number,
  { isGiverMuted, ofReceiver }: GiftBans,
): Promise<Verdict> {
  const actorId = await findUserId(tx, caller);
  // So that two at once can't both use what's left for today.
  await tx.execute(
    sql`select pg_advisory_xact_lock(hashtextextended(${`gift ${actorId}`}, 0))`,
  );
  const receiverId = await findUserId(tx, receiver);
  const role = await getRole(tx, actorId);
  const verdict = (refusal: Refusal | null, left = 0): Verdict => ({
    actorId,
    receiverId,
    refusal,
    left,
  });
  if (!actorId || !canGive(role)) return verdict("not_admin");
  // A gift comes with a note, so it would be a way to write to people.
  // Looks again, as finding a character can take long enough to be muted.
  const { bans } = await findBans(tx, actorId);
  if (isGiverMuted || bans.some((row) => !isOver(row))) {
    return verdict("giver_muted");
  }
  if (!receiverId) return verdict("no_account");
  if (receiverId === actorId && role !== "owner") return verdict("self");
  if (ofReceiver) return verdict(ofReceiver.isMute ? "muted" : "banned");
  if (role === "owner") return verdict(null);
  const given = await countGiven(tx, actorId, kind);
  const left = Math.max(0, DAILY_LIMITS[kind] - given);
  return verdict(amount > left ? "over_limit" : null, left);
}

/** Null if this request was logged before. */
async function log(
  db: Db | Transaction,
  { interactionId, discordId, guildId, channelId }: Caller,
  entry: Omit<
    typeof botLog.$inferInsert,
    "interactionId" | "actorDiscordId" | "guildId" | "channelId"
  >,
): Promise<number | null> {
  const [row] = await db
    .insert(botLog)
    .values({
      interactionId,
      actorDiscordId: discordId,
      guildId,
      channelId,
      ...entry,
    })
    .onConflictDoNothing({ target: botLog.interactionId })
    .returning({ id: botLog.id });
  return row?.id ?? null;
}

export async function giveBoxes(
  caller: Caller,
  { receiver, amount, note }: BoxesGift,
): Promise<{ result: "given" } | Refused | Repeat> {
  const bans = await findGiftBans(caller, receiver);
  return requireDb().transaction(async (tx) => {
    const { actorId, receiverId, refusal, left } = await judge(
      tx,
      caller.discordId,
      receiver,
      "boxes",
      amount,
      bans,
    );
    const logId = await log(tx, caller, {
      command: "gift boxes",
      result: refusal ?? "given",
      actorUserId: actorId,
      receiverDiscordId: receiver,
      receiverUserId: receiverId,
      amount,
      note,
    });
    if (logId === null) return { result: "repeat" };
    if (refusal) return { result: refusal, left };
    const [{ id }] = await tx
      .insert(gift)
      .values({ userId: receiverId!, amount, note })
      .returning({ id: gift.id });
    await tx.update(botLog).set({ giftId: id }).where(eq(botLog.id, logId));
    return { result: "given" };
  });
}

/** Looks whether someone may give a card, before looking for the character. */
export async function askCard(
  caller: Caller,
  { receiver, character, rarity, note }: CardGift,
): Promise<{ result: "asked"; logId: number } | Refused | Repeat> {
  const bans = await findGiftBans(caller, receiver);
  return requireDb().transaction(async (tx) => {
    const { actorId, receiverId, refusal, left } = await judge(
      tx,
      caller.discordId,
      receiver,
      "card",
      1,
      bans,
    );
    const logId = await log(tx, caller, {
      command: "gift card",
      result: refusal ?? "asked",
      actorUserId: actorId,
      receiverDiscordId: receiver,
      receiverUserId: receiverId,
      amount: 1,
      character,
      rarity,
      note,
    });
    if (logId === null) return { result: "repeat" };
    return refusal ? { result: refusal, left } : { result: "asked", logId };
  });
}

const isTheirs = (logId: number, { discordId, guildId }: Caller) =>
  and(
    eq(botLog.id, logId),
    eq(botLog.actorDiscordId, discordId),
    eq(botLog.guildId, guildId),
    eq(botLog.command, "gift card"),
  );

const isFresh = sql<boolean>`${botLog.createdAt} > now() - make_interval(mins => ${CARD_MINUTES})`;

/** A card that was looked up and can still be given. */
export async function getAskedCard(
  caller: Caller,
  logId: number,
): Promise<CardGift | null> {
  const [row] = await requireDb()
    .select()
    .from(botLog)
    .where(and(isTheirs(logId, caller), eq(botLog.result, "asked"), isFresh));
  return row
    ? {
        receiver: row.receiverDiscordId!,
        character: row.character!,
        rarity: row.rarity!,
        note: row.note,
      }
    : null;
}

export type CardResult =
  | { result: "given"; card: CardGift }
  | (Refused & { receiver: string })
  | { result: "expired" }
  | { result: "unknown_character" }
  | Repeat;

/** Gives a card that was looked up before, once. */
export async function giveCard(
  caller: Caller,
  logId: number,
  characterId: number,
): Promise<CardResult> {
  const asked = await getAskedCard(caller, logId);
  const [character, bans] = asked
    ? await Promise.all([
        getCharactersByIds([characterId]).then(
          (all) => all.get(characterId),
          (error) => {
            console.error("Could not look up a character to give", error);
            return undefined;
          },
        ),
        findGiftBans(caller, asked.receiver),
      ])
    : [];
  if (asked && !character) return { result: "unknown_character" };
  return requireDb().transaction(async (tx) => {
    const [row] = await tx
      .select({ result: botLog.result, isFresh })
      .from(botLog)
      .where(isTheirs(logId, caller))
      .for("update");
    if (!row) return { result: "expired" };
    if (row.result !== "asked") return { result: "repeat" };
    if (!row.isFresh || !asked || !character || !bans)
      return { result: "expired" };

    const { receiver, rarity } = asked;
    const { actorId, receiverId, refusal, left } = await judge(
      tx,
      caller.discordId,
      receiver,
      "card",
      1,
      bans,
    );
    await tx
      .update(botLog)
      .set({
        result: refusal ?? "given",
        actorUserId: actorId,
        receiverUserId: receiverId,
        characterId,
        character: character.name,
        // It counts for the day it's given on.
        createdAt: sql`now()`,
      })
      .where(eq(botLog.id, logId));
    if (refusal) return { result: refusal, left, receiver };
    await addPickedCard(tx, receiverId!, boxDay(new Date()), {
      characterId,
      rarity,
    });
    return { result: "given", card: { ...asked, character: character.name } };
  });
}

/** Characters by name, best match first. Only ones that can be on a card. */
export async function findCharacters(q: string): Promise<Candidate[]> {
  const { people } = await searchCharacters(q.toLowerCase(), 1);
  const ids = people.map(({ id }) => id);
  const known = await getCharactersByIds(ids);
  return ids.flatMap((id) => known.get(id) ?? []);
}

/** Notes that someone used one of Shasho's other commands, or tried to. */
export async function logCommand(
  caller: Caller,
  command: string,
  result: Extract<LogResult, "used" | "not_allowed">,
) {
  const actorUserId = await findUserId(requireDb(), caller.discordId);
  await log(requireDb(), caller, { command, result, actorUserId });
}

export const LOG_PAGE = 5;

/**
 * What happened, newest first: from an entry on, and only to or by one person
 * if there is one. Null if the caller isn't an admin.
 */
export async function getGiftLog(
  caller: Caller,
  { person, before }: { person: string | null; before: number | null },
): Promise<{ entries: LogEntry[]; hasOlder: boolean } | null> {
  const db = requireDb();
  const actorUserId = await findUserId(db, caller.discordId);
  const isAllowed = canGive(await getRole(db, actorUserId));
  await log(db, caller, {
    command: "gift log",
    result: isAllowed ? "viewed" : "not_admin",
    actorUserId,
    receiverDiscordId: person,
  });
  if (!isAllowed) return null;
  const rows = await db
    .select({
      id: botLog.id,
      command: botLog.command,
      result: botLog.result,
      actor: botLog.actorDiscordId,
      receiver: botLog.receiverDiscordId,
      channelId: botLog.channelId,
      amount: botLog.amount,
      opened: gift.opened,
      character: botLog.character,
      rarity: sql<Rarity | null>`${botLog.rarity}`,
      note: botLog.note,
      at: botLog.createdAt,
    })
    .from(botLog)
    .leftJoin(gift, eq(gift.id, botLog.giftId))
    .where(
      and(
        eq(botLog.guildId, caller.guildId),
        // Neither of these changed anything.
        notInArray(botLog.result, ["asked", "viewed"]),
        before === null ? undefined : lt(botLog.id, before),
        person === null
          ? undefined
          : or(
              eq(botLog.actorDiscordId, person),
              eq(botLog.receiverDiscordId, person),
            ),
      ),
    )
    .orderBy(desc(botLog.id))
    .limit(LOG_PAGE + 1);
  return {
    entries: rows.slice(0, LOG_PAGE),
    hasOlder: rows.length > LOG_PAGE,
  };
}
