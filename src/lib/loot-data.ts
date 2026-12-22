import "server-only";
import { randomInt } from "node:crypto";
import { and, count, countDistinct, desc, eq, max } from "drizzle-orm";
import { getDb } from "@/db";
import { lootBox, lootCharacter } from "@/db/schema";
import {
  getCharacterLimits,
  getCharactersByIds,
  getRankedCharacters,
  MAX_IDS,
  sampleCharacters,
} from "./anilist";
import { fillBox, type LootCard, type Rarity } from "./loot";

// Callers must pass the id of the signed-in user, never one from the browser.

function requireDb() {
  const db = getDb();
  if (!db) throw new Error("DATABASE_URL is not set");
  return db;
}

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
    .where(and(eq(lootCharacter.userId, userId), eq(lootCharacter.day, day)))
    .orderBy(lootCharacter.slot);
  return rows.length > 0 ? toCards(rows) : null;
}

/** Opens a day's box, or returns the same cards again if it's already open. */
export async function openBox(
  userId: string,
  day: string,
): Promise<LootCard[]> {
  const opened = await getBox(userId, day);
  if (opened) return opened;

  const { newestId, lastRankedFavourites } = await getCharacterLimits();
  const cards = await fillBox((limit) => randomInt(limit), {
    ranked: getRankedCharacters,
    sample: () =>
      sampleCharacters(
        Array.from({ length: MAX_IDS }, () => randomInt(1, newestId + 1)),
      ),
    lastRankedFavourites,
  });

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

/** How many different characters someone owns of each rarity. */
export async function getCollectionCounts(
  userId: string,
): Promise<Partial<Record<Rarity, number>>> {
  const best = requireDb()
    .select({ rarity: max(lootCharacter.rarity).as("rarity") })
    .from(lootCharacter)
    .where(eq(lootCharacter.userId, userId))
    .groupBy(lootCharacter.characterId)
    .as("best");
  const rows = await requireDb()
    .select({ rarity: best.rarity, count: count() })
    .from(best)
    .groupBy(best.rarity);
  return Object.fromEntries(rows.map((row) => [row.rarity, row.count]));
}

export type CollectionCard = LootCard & { copies: number };

/** Rarest first, then newest. A character's best pull sets its rarity. */
export async function getCollectionPage(
  userId: string,
  page: number,
): Promise<CollectionCard[]> {
  const rarity = max(lootCharacter.rarity);
  const rows = await requireDb()
    .select({
      characterId: lootCharacter.characterId,
      rarity,
      copies: countDistinct(lootCharacter.day),
    })
    .from(lootCharacter)
    .where(eq(lootCharacter.userId, userId))
    .groupBy(lootCharacter.characterId)
    .orderBy(
      desc(rarity),
      desc(max(lootCharacter.day)),
      lootCharacter.characterId,
    )
    .limit(MAX_IDS)
    .offset((page - 1) * MAX_IDS);
  return toCards(rows.map((row) => ({ ...row, rarity: row.rarity as Rarity })));
}
