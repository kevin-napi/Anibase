import "server-only";
import { randomInt } from "node:crypto";
import {
  and,
  asc,
  count,
  desc,
  eq,
  inArray,
  isNull,
  max,
  or,
  sql,
  TransactionRollbackError,
} from "drizzle-orm";
import { getDb } from "@/db";
import { lootBox, lootCharacter, profile } from "@/db/schema";
import {
  getCharacterLimits,
  getCharactersByIds,
  getRankedCharacters,
  MAX_IDS,
  sampleCharacters,
} from "./anilist";
import {
  BOX_SIZE,
  fillBox,
  streakOf,
  TRADE_BOX_SIZE,
  TRADE_SIZE,
  type LootCard,
  type Rarity,
  type Streak,
  type TradeCard,
} from "./loot";

// Callers must pass the id of the signed-in user, never one from the browser.

function requireDb() {
  const db = getDb();
  if (!db) throw new Error("DATABASE_URL is not set");
  return db;
}

/** Leaves out cards that were traded away. */
const isOwnedBy = (userId: string) =>
  and(eq(lootCharacter.userId, userId), isNull(lootCharacter.tradedAt));

type Owned = { characterId: number; rarity: Rarity };

/** Adds names and portraits. Characters AniList has removed are left out. */
async function toCards<T extends Owned>(owned: T[]) {
  const characters = await getCharactersByIds(owned.map((o) => o.characterId));
  return owned.flatMap((item) => {
    const character = characters.get(item.characterId);
    return character ? [{ ...character, ...item }] : [];
  });
}

export async function hasOpenedBox(userId: string, day: string) {
  const rows = await requireDb()
    .select({ day: lootBox.day })
    .from(lootBox)
    .where(and(eq(lootBox.userId, userId), eq(lootBox.day, day)));
  return rows.length > 0;
}

/** The cards from a day's box, or null if it hasn't been opened. */
export async function getBox(
  userId: string,
  day: string,
): Promise<LootCard[] | null> {
  const rows = await requireDb()
    .select({
      characterId: lootCharacter.characterId,
      rarity: lootCharacter.rarity,
    })
    .from(lootCharacter)
    .where(
      and(
        eq(lootCharacter.userId, userId),
        eq(lootCharacter.day, day),
        eq(lootCharacter.trade, 0),
      ),
    )
    .orderBy(lootCharacter.slot);
  return rows.length > 0 ? toCards(rows) : null;
}

async function drawCards(size: number): Promise<LootCard[]> {
  const { newestId, lastRankedFavourites } = await getCharacterLimits();
  return fillBox(
    (limit) => randomInt(limit),
    {
      ranked: getRankedCharacters,
      sample: () =>
        sampleCharacters(
          Array.from({ length: MAX_IDS }, () => randomInt(1, newestId + 1)),
        ),
      lastRankedFavourites,
    },
    size,
  );
}

export async function getStreak(userId: string, day: string): Promise<Streak> {
  const rows = await requireDb()
    .select({ day: lootBox.day })
    .from(lootBox)
    .where(eq(lootBox.userId, userId))
    .orderBy(desc(lootBox.day));
  return streakOf(
    rows.map((row) => row.day),
    day,
  );
}

/** Opens a day's box, or returns the same cards again if it's already open. */
export async function openBox(
  userId: string,
  day: string,
): Promise<LootCard[]> {
  const opened = await getBox(userId, day);
  if (opened) return opened;

  const { isDoubleToday } = await getStreak(userId, day);
  const cards = await drawCards(isDoubleToday ? 2 * BOX_SIZE : BOX_SIZE);

  const saved = await requireDb().transaction(async (tx) => {
    const box = await tx
      .insert(lootBox)
      .values({ userId, day })
      .onConflictDoNothing()
      .returning({ day: lootBox.day });
    if (box.length === 0) return false;
    await tx.insert(lootCharacter).values(
      cards.map(({ id, rarity }, slot) => ({
        userId,
        day,
        slot,
        characterId: id,
        rarity,
      })),
    );
    return true;
  });
  // Another tab got there first: its cards are the ones that count.
  return saved ? cards : ((await getBox(userId, day)) ?? []);
}

/** Only under `npm run dev`: a production build always says false. */
export const canOpenTestBoxes = process.env.NODE_ENV === "development";

/** Opens an extra box for free, to try out the odds. */
export async function openTestBox(
  userId: string,
  day: string,
): Promise<LootCard[]> {
  if (!canOpenTestBoxes) throw new Error("Test boxes are for development only");
  const cards = await drawCards(BOX_SIZE);
  await requireDb().transaction((tx) => addExtraBox(tx, userId, day, cards));
  return cards;
}

/** Every card someone ever pulled, traded away or not. */
export async function getPullCounts(
  userId: string,
): Promise<Partial<Record<Rarity, number>>> {
  const rows = await requireDb()
    .select({ rarity: lootCharacter.rarity, count: count() })
    .from(lootCharacter)
    .where(eq(lootCharacter.userId, userId))
    .groupBy(lootCharacter.rarity);
  return Object.fromEntries(rows.map((row) => [row.rarity, row.count]));
}

/** How many different characters someone owns of each rarity. */
export async function getCollectionCounts(
  userId: string,
): Promise<Partial<Record<Rarity, number>>> {
  const best = requireDb()
    .select({ rarity: max(lootCharacter.rarity).as("rarity") })
    .from(lootCharacter)
    .where(isOwnedBy(userId))
    .groupBy(lootCharacter.characterId)
    .as("best");
  const rows = await requireDb()
    .select({ rarity: best.rarity, count: count() })
    .from(best)
    .groupBy(best.rarity);
  return Object.fromEntries(rows.map((row) => [row.rarity, row.count]));
}

/** Which of these characters someone has ever pulled, traded away or not. */
export async function getFoundCharacters(
  userId: string,
  characterIds: number[],
): Promise<Set<number>> {
  const rows = await requireDb()
    .selectDistinct({ id: lootCharacter.characterId })
    .from(lootCharacter)
    .where(
      and(
        eq(lootCharacter.userId, userId),
        inArray(lootCharacter.characterId, characterIds),
      ),
    );
  return new Set(rows.map((row) => row.id));
}

export type CollectionCard = LootCard & { copies: number };

/** Rarest first, then newest. A character's best pull sets its rarity. */
export async function getCollectionPage(
  userId: string,
  page: number,
): Promise<CollectionCard[]> {
  return toCards(await getOwned(userId, MAX_IDS, (page - 1) * MAX_IDS));
}

/** The same, before asking AniList who they are. */
export async function getOwned(userId: string, limit: number, offset = 0) {
  const rarity = max(lootCharacter.rarity);
  const rows = await requireDb()
    .select({
      characterId: lootCharacter.characterId,
      rarity,
      copies: count(),
    })
    .from(lootCharacter)
    .where(isOwnedBy(userId))
    .groupBy(lootCharacter.characterId)
    .orderBy(
      desc(rarity),
      desc(max(lootCharacter.day)),
      lootCharacter.characterId,
    )
    .limit(limit)
    .offset(offset);
  return rows.map((row) => ({ ...row, rarity: row.rarity as Rarity }));
}

/**
 * Every copy someone can trade. Spares are the less rare copies. The last copy
 * of the character in their profile picture has to stay.
 */
function tradeableCopies(userId: string) {
  const copies = requireDb()
    .select({
      day: lootCharacter.day,
      slot: lootCharacter.slot,
      characterId: lootCharacter.characterId,
      rarity: lootCharacter.rarity,
      isSpare: sql<boolean>`row_number() over (
        partition by ${lootCharacter.characterId}
        order by ${lootCharacter.rarity} desc, ${lootCharacter.day}, ${lootCharacter.slot}
      ) > 1`.as("is_spare"),
    })
    .from(lootCharacter)
    .where(isOwnedBy(userId))
    .as("copies");
  const picture = requireDb()
    .select({ picture: profile.picture })
    .from(profile)
    .where(eq(profile.userId, userId));
  const isPicture = sql`coalesce((${picture}) = 'character:' || ${copies.characterId}, false)`;
  return { copies, canTrade: sql`(${copies.isSpare} or not ${isPicture})` };
}

export async function countTradeable(userId: string): Promise<number> {
  const { copies, canTrade } = tradeableCopies(userId);
  const [row] = await requireDb()
    .select({ count: count() })
    .from(copies)
    .where(canTrade);
  return row.count;
}

/** The first cards to consider trading: spares, then the most common. */
export async function getTradeChoices(userId: string): Promise<TradeCard[]> {
  const { copies, canTrade } = tradeableCopies(userId);
  const rows = await requireDb()
    .select()
    .from(copies)
    .where(canTrade)
    .orderBy(desc(copies.isSpare), asc(copies.rarity), copies.day, copies.slot)
    .limit(MAX_IDS);
  return (await toCards(rows)).map(({ day, slot, ...card }) => ({
    ...card,
    key: `${day}:${slot}`,
  }));
}

type Transaction = Parameters<
  Parameters<ReturnType<typeof requireDb>["transaction"]>[0]
>[0];

/** Boxes on the same day take turns, so their slots and cards can't clash. */
async function lockDay(tx: Transaction, userId: string, day: string) {
  await tx
    .select({ day: lootBox.day })
    .from(lootBox)
    .where(and(eq(lootBox.userId, userId), eq(lootBox.day, day)))
    .for("update");
}

/** Saves a box on top of the ones from a day whose daily box is open. */
async function addExtraBox(
  tx: Transaction,
  userId: string,
  day: string,
  cards: LootCard[],
) {
  await lockDay(tx, userId, day);
  const [last] = await tx
    .select({
      slot: max(lootCharacter.slot),
      trade: max(lootCharacter.trade),
    })
    .from(lootCharacter)
    .where(and(eq(lootCharacter.userId, userId), eq(lootCharacter.day, day)));
  await tx.insert(lootCharacter).values(
    cards.map(({ id, rarity }, index) => ({
      userId,
      day,
      slot: (last.slot ?? -1) + 1 + index,
      characterId: id,
      rarity,
      trade: (last.trade ?? 0) + 1,
    })),
  );
}

export type Trade =
  | { cards: LootCard[] }
  | { refused: "unavailable" | "box unopened" };

/** Swaps ten cards for a new box, in one go or not at all. */
export async function tradeCards(
  userId: string,
  today: string,
  chosen: { day: string; slot: number }[],
): Promise<Trade> {
  // Checked before drawing, so bad requests don't cost AniList requests.
  if (!(await hasOpenedBox(userId, today))) return { refused: "box unopened" };
  const { copies, canTrade } = tradeableCopies(userId);
  const available = await requireDb()
    .select({ day: copies.day })
    .from(copies)
    .where(
      and(
        canTrade,
        or(
          ...chosen.map(({ day, slot }) =>
            and(eq(copies.day, day), eq(copies.slot, slot)),
          ),
        ),
      ),
    );
  if (available.length !== TRADE_SIZE) return { refused: "unavailable" };

  const cards = await drawCards(TRADE_BOX_SIZE);
  const trade = requireDb().transaction(async (tx) => {
    await lockDay(tx, userId, today);
    const given = await tx
      .update(lootCharacter)
      .set({ tradedAt: new Date() })
      .where(
        and(
          isOwnedBy(userId),
          or(
            ...chosen.map(({ day, slot }) =>
              and(eq(lootCharacter.day, day), eq(lootCharacter.slot, slot)),
            ),
          ),
        ),
      )
      .returning({ slot: lootCharacter.slot });
    // Another tab traded some of these first, so give the rest back.
    if (given.length !== TRADE_SIZE) tx.rollback();
    await addExtraBox(tx, userId, today, cards);
    return { cards };
  });
  return trade.catch((error) => {
    if (error instanceof TransactionRollbackError) {
      return { refused: "unavailable" as const };
    }
    throw error;
  });
}
