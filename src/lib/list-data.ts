import "server-only";
import { and, avg, count, desc, eq, inArray, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { listEntry } from "@/db/schema";
import type { ListEntry, ListStatus } from "./list";

// Callers must pass the id of the signed-in user, never one from the browser.

function requireDb() {
  const db = getDb();
  if (!db) throw new Error("DATABASE_URL is not set");
  return db;
}

const ENTRY_FIELDS = {
  status: listEntry.status,
  score: listEntry.score,
  progress: listEntry.progress,
};

const isEntry = (userId: string, animeId: number) =>
  and(eq(listEntry.userId, userId), eq(listEntry.animeId, animeId));

export async function getEntry(
  userId: string,
  animeId: number,
): Promise<ListEntry | null> {
  const rows = await requireDb()
    .select(ENTRY_FIELDS)
    .from(listEntry)
    .where(isEntry(userId, animeId));
  return rows[0] ?? null;
}

export async function saveEntry(
  userId: string,
  animeId: number,
  entry: ListEntry,
) {
  await requireDb()
    .insert(listEntry)
    .values({ userId, animeId, ...entry })
    .onConflictDoUpdate({
      target: [listEntry.userId, listEntry.animeId],
      set: { ...entry, updatedAt: new Date() },
    });
}

export type ImportedRow = {
  animeId: number;
  entry: ListEntry;
  updatedAt: Date;
};

/** Keeps each statement well under Postgres's limit on parameters. */
const ROWS_PER_INSERT = 1000;

/** Adds many anime at once. Ones already on the list only change on replace. */
export async function saveImported(
  userId: string,
  imported: ImportedRow[],
  replace: boolean,
): Promise<{ added: number; updated: number; kept: number }> {
  let added = 0;
  let updated = 0;
  for (let i = 0; i < imported.length; i += ROWS_PER_INSERT) {
    const insert = requireDb()
      .insert(listEntry)
      .values(
        imported
          .slice(i, i + ROWS_PER_INSERT)
          .map(({ animeId, entry, updatedAt }) => ({
            userId,
            animeId,
            ...entry,
            updatedAt,
          })),
      );
    const saved = await (
      replace
        ? insert.onConflictDoUpdate({
            target: [listEntry.userId, listEntry.animeId],
            set: {
              status: sql`excluded.status`,
              score: sql`excluded.score`,
              progress: sql`excluded.progress`,
              updatedAt: sql`excluded.updated_at`,
            },
          })
        : insert.onConflictDoNothing()
    )
      // Postgres leaves xmax at 0 on rows that weren't there before.
      .returning({ isNew: sql<boolean>`xmax = 0` });
    const fresh = saved.filter((row) => row.isNew).length;
    added += fresh;
    updated += saved.length - fresh;
  }
  return { added, updated, kept: imported.length - added - updated };
}

export async function deleteEntry(userId: string, animeId: number) {
  await requireDb().delete(listEntry).where(isEntry(userId, animeId));
}

/**
 * Adds one watched episode; the last one completes the show. Returns the new
 * entry, or null if there was nothing left to watch.
 */
export async function addEpisode(
  userId: string,
  animeId: number,
  episodes: number | null,
): Promise<ListEntry | null> {
  // Done in SQL so quick repeated clicks each count, and never pass the total.
  const next = sql`${listEntry.progress} + 1`;
  const rows = await requireDb()
    .update(listEntry)
    .set({
      progress: next,
      status: episodes
        ? sql`case when ${next} >= ${episodes} then 'completed'::list_status else ${listEntry.status} end`
        : undefined,
      updatedAt: new Date(),
    })
    .where(
      and(
        isEntry(userId, animeId),
        eq(listEntry.status, "watching"),
        episodes ? sql`${listEntry.progress} < ${episodes}` : undefined,
      ),
    )
    .returning(ENTRY_FIELDS);
  return rows[0] ?? null;
}

/**
 * Reverses addEpisode. Returns false, changing nothing, if the entry has moved
 * on since that episode was added.
 */
export async function undoEpisode(
  userId: string,
  animeId: number,
  episode: number,
): Promise<boolean> {
  const rows = await requireDb()
    .update(listEntry)
    .set({
      progress: episode - 1,
      status: "watching",
      updatedAt: new Date(),
    })
    .where(
      and(
        isEntry(userId, animeId),
        eq(listEntry.progress, episode),
        inArray(listEntry.status, ["watching", "completed"]),
      ),
    )
    .returning({ animeId: listEntry.animeId });
  return rows.length > 0;
}

export async function getListCounts(
  userId: string,
): Promise<Partial<Record<ListStatus, number>>> {
  const rows = await requireDb()
    .select({ status: listEntry.status, count: count() })
    .from(listEntry)
    .where(eq(listEntry.userId, userId))
    .groupBy(listEntry.status);
  return Object.fromEntries(rows.map((row) => [row.status, row.count]));
}

/** Most recently updated first. */
export async function getListPage(
  userId: string,
  status: ListStatus,
  page: number,
  pageSize: number,
): Promise<(ListEntry & { animeId: number })[]> {
  return requireDb()
    .select({ animeId: listEntry.animeId, ...ENTRY_FIELDS })
    .from(listEntry)
    .where(and(eq(listEntry.userId, userId), eq(listEntry.status, status)))
    .orderBy(desc(listEntry.updatedAt), listEntry.animeId)
    .limit(pageSize)
    .offset((page - 1) * pageSize);
}

/** The average rating from Anibase users, or null when nobody has rated it. */
export async function getCommunityScore(
  animeId: number,
): Promise<{ average: number; ratings: number } | null> {
  const [row] = await requireDb()
    .select({ average: avg(listEntry.score), ratings: count(listEntry.score) })
    .from(listEntry)
    .where(eq(listEntry.animeId, animeId));
  return row.average === null
    ? null
    : { average: Number(row.average), ratings: row.ratings };
}
