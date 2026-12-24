import "server-only";
import { and, avg, count, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { listEntry } from "@/db/schema";
import type { ListEntry, ListStatus } from "./list";
import type { ListSort, ListView } from "./list-view";
import type { MediaKind } from "./types";

// Callers must pass the id of the signed-in user, never one from the browser. The
// one exception is reading the list of someone whose profile shows it.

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

const isEntry = (userId: string, mediaId: number) =>
  and(eq(listEntry.userId, userId), eq(listEntry.mediaId, mediaId));

export async function getEntry(
  userId: string,
  mediaId: number,
): Promise<ListEntry | null> {
  const rows = await requireDb()
    .select(ENTRY_FIELDS)
    .from(listEntry)
    .where(isEntry(userId, mediaId));
  return rows[0] ?? null;
}

/** Someone's entries for the given media, keyed by id. */
export async function getEntries(
  userId: string,
  mediaIds: number[],
): Promise<Map<number, ListEntry>> {
  const rows = await requireDb()
    .select({ mediaId: listEntry.mediaId, ...ENTRY_FIELDS })
    .from(listEntry)
    .where(
      and(eq(listEntry.userId, userId), inArray(listEntry.mediaId, mediaIds)),
    );
  return new Map(rows.map(({ mediaId, ...entry }) => [mediaId, entry]));
}

/** Plans to watch or read something, unless it's on the list already. */
export async function addPlanned(
  userId: string,
  kind: MediaKind,
  mediaId: number,
) {
  await requireDb()
    .insert(listEntry)
    .values({ userId, kind, mediaId, status: "planning" })
    .onConflictDoNothing();
}

/** Reverses addPlanned. Entries with anything more in them stay. */
export async function deletePlanned(userId: string, mediaId: number) {
  await requireDb()
    .delete(listEntry)
    .where(
      and(
        isEntry(userId, mediaId),
        eq(listEntry.status, "planning"),
        isNull(listEntry.score),
        eq(listEntry.progress, 0),
      ),
    );
}

export async function saveEntry(
  userId: string,
  kind: MediaKind,
  mediaId: number,
  entry: ListEntry,
) {
  await requireDb()
    .insert(listEntry)
    .values({ userId, kind, mediaId, ...entry })
    .onConflictDoUpdate({
      target: [listEntry.userId, listEntry.mediaId],
      set: { ...entry, updatedAt: new Date() },
    });
}

export type ImportedRow = {
  mediaId: number;
  entry: ListEntry;
  updatedAt: Date;
};

/** Keeps each statement well under Postgres's limit on parameters. */
const ROWS_PER_INSERT = 1000;

/** Adds many anime or manga at once. Ones already on the list only change on replace. */
export async function saveImported(
  userId: string,
  kind: MediaKind,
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
          .map(({ mediaId, entry, updatedAt }) => ({
            userId,
            kind,
            mediaId,
            ...entry,
            updatedAt,
          })),
      );
    const saved = await (
      replace
        ? insert.onConflictDoUpdate({
            target: [listEntry.userId, listEntry.mediaId],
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

export async function deleteEntry(userId: string, mediaId: number) {
  await requireDb().delete(listEntry).where(isEntry(userId, mediaId));
}

/**
 * Adds one episode or chapter; the last one completes the series. Returns the
 * new entry, or null if there was nothing left.
 */
export async function addProgress(
  userId: string,
  mediaId: number,
  length: number | null,
): Promise<ListEntry | null> {
  // Done in SQL so quick repeated clicks each count, and never pass the total.
  const next = sql`${listEntry.progress} + 1`;
  const rows = await requireDb()
    .update(listEntry)
    .set({
      progress: next,
      status: length
        ? sql`case when ${next} >= ${length} then 'completed'::list_status else ${listEntry.status} end`
        : undefined,
      updatedAt: new Date(),
    })
    .where(
      and(
        isEntry(userId, mediaId),
        eq(listEntry.status, "watching"),
        length ? sql`${listEntry.progress} < ${length}` : undefined,
      ),
    )
    .returning(ENTRY_FIELDS);
  return rows[0] ?? null;
}

/**
 * Reverses addProgress. Returns false, changing nothing, if the entry has moved
 * on since.
 */
export async function undoProgress(
  userId: string,
  mediaId: number,
  progress: number,
): Promise<boolean> {
  const rows = await requireDb()
    .update(listEntry)
    .set({
      progress: progress - 1,
      status: "watching",
      updatedAt: new Date(),
    })
    .where(
      and(
        isEntry(userId, mediaId),
        eq(listEntry.progress, progress),
        inArray(listEntry.status, ["watching", "completed"]),
      ),
    )
    .returning({ mediaId: listEntry.mediaId });
  return rows.length > 0;
}

/** Counts a whole list, or only the given media on it. */
export async function getListCounts(
  userId: string,
  kind: MediaKind,
  mediaIds?: number[],
): Promise<Partial<Record<ListStatus, number>>> {
  const rows = await requireDb()
    .select({ status: listEntry.status, count: count() })
    .from(listEntry)
    .where(
      and(
        eq(listEntry.userId, userId),
        eq(listEntry.kind, kind),
        mediaIds && inArray(listEntry.mediaId, mediaIds),
      ),
    )
    .groupBy(listEntry.status);
  return Object.fromEntries(rows.map((row) => [row.status, row.count]));
}

type Section = Pick<ListView, "kind" | "status">;

const inSection = (userId: string, { kind, status }: Section) =>
  and(
    eq(listEntry.userId, userId),
    eq(listEntry.kind, kind),
    status === "all" ? undefined : eq(listEntry.status, status),
  );

/** The ids of everything in a section, lowest first. */
export async function getListIds(
  userId: string,
  section: Section,
): Promise<number[]> {
  const rows = await requireDb()
    .select({ mediaId: listEntry.mediaId })
    .from(listEntry)
    .where(inSection(userId, section))
    .orderBy(listEntry.mediaId);
  return rows.map((row) => row.mediaId);
}

export type ListRow = ListEntry & { mediaId: number };

/**
 * One page of a list, or of only the given media on it. Titles and dates aren't
 * stored here, so those sorts come out as most recently updated first.
 */
export async function getListPage(
  userId: string,
  { sort, page, ...section }: Section & { sort: ListSort; page: number },
  pageSize: number,
  mediaIds?: number[],
): Promise<ListRow[]> {
  const byRating = {
    highest: sql`${listEntry.score} desc nulls last`,
    lowest: sql`${listEntry.score} asc nulls last`,
  };
  return requireDb()
    .select({ mediaId: listEntry.mediaId, ...ENTRY_FIELDS })
    .from(listEntry)
    .where(
      and(
        inSection(userId, section),
        mediaIds && inArray(listEntry.mediaId, mediaIds),
      ),
    )
    .orderBy(
      ...(sort === "highest" || sort === "lowest" ? [byRating[sort]] : []),
      desc(listEntry.updatedAt),
      listEntry.mediaId,
    )
    .limit(pageSize)
    .offset((page - 1) * pageSize);
}

/** The average rating from Anistub users, or null when nobody has rated it. */
export async function getCommunityScore(
  mediaId: number,
): Promise<{ average: number; ratings: number } | null> {
  const [row] = await requireDb()
    .select({ average: avg(listEntry.score), ratings: count(listEntry.score) })
    .from(listEntry)
    .where(eq(listEntry.mediaId, mediaId));
  return row.average === null
    ? null
    : { average: Number(row.average), ratings: row.ratings };
}
