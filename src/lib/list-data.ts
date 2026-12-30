import "server-only";
import {
  and,
  avg,
  between,
  count,
  desc,
  eq,
  gt,
  inArray,
  isNotNull,
  isNull,
  or,
  sql,
} from "drizzle-orm";
import { getDb } from "@/db";
import { listEntry } from "@/db/schema";
import { finishDay } from "./finish-day";
import type { ListEntry, ListStatus } from "./list";
import type { ListSort, ListView } from "./list-view";
import type { StatsRow } from "./stats";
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

/** Completing something is finishing it that day, unless it was completed already. */
export async function saveEntry(
  userId: string,
  kind: MediaKind,
  mediaId: number,
  entry: ListEntry,
  today = finishDay(null),
) {
  const isCompleted = entry.status === "completed";
  await requireDb()
    .insert(listEntry)
    .values({
      ...{ userId, kind, mediaId, ...entry },
      finishedOn: isCompleted ? today : null,
    })
    .onConflictDoUpdate({
      target: [listEntry.userId, listEntry.mediaId],
      set: {
        ...entry,
        finishedOn: isCompleted
          ? sql`case when ${listEntry.status} = 'completed' then ${listEntry.finishedOn} else ${today}::date end`
          : null,
        updatedAt: new Date(),
      },
    });
}

/** Null when it isn't completed, or nobody knows. */
export async function getFinishedOn(
  userId: string,
  mediaId: number,
): Promise<string | null> {
  const [row] = await requireDb()
    .select({ finishedOn: listEntry.finishedOn })
    .from(listEntry)
    .where(and(isEntry(userId, mediaId), eq(listEntry.status, "completed")));
  return row?.finishedOn ?? null;
}

/** Returns false, changing nothing, if it isn't completed. */
export async function saveFinishedOn(
  userId: string,
  mediaId: number,
  day: string | null,
): Promise<boolean> {
  const rows = await requireDb()
    .update(listEntry)
    .set({ finishedOn: day })
    .where(and(isEntry(userId, mediaId), eq(listEntry.status, "completed")))
    .returning({ mediaId: listEntry.mediaId });
  return rows.length > 0;
}

export type FinishedRow = {
  mediaId: number;
  score: number | null;
  progress: number;
  finishedOn: string;
};

const isCompletedAnime = (userId: string) =>
  and(
    eq(listEntry.userId, userId),
    eq(listEntry.kind, "anime"),
    eq(listEntry.status, "completed"),
  );

const inYear = (year: number) =>
  between(listEntry.finishedOn, `${year}-01-01`, `${year}-12-31`);

/** The anime someone finished in a year, first one first. */
export async function getFinished(
  userId: string,
  year: number,
): Promise<FinishedRow[]> {
  return requireDb()
    .select({
      mediaId: listEntry.mediaId,
      score: listEntry.score,
      progress: listEntry.progress,
      finishedOn: sql<string>`${listEntry.finishedOn}`,
    })
    .from(listEntry)
    .where(and(isCompletedAnime(userId), inYear(year)))
    .orderBy(listEntry.finishedOn, listEntry.mediaId);
}

/** The years someone finished anime in, and how many have no date. */
export async function getFinishYears(
  userId: string,
): Promise<{ years: number[]; undated: number }> {
  const year = sql<
    number | null
  >`extract(year from ${listEntry.finishedOn})::int`;
  const rows = await requireDb()
    .select({ year, count: count() })
    .from(listEntry)
    .where(isCompletedAnime(userId))
    .groupBy(year);
  return {
    years: rows.flatMap((row) => row.year ?? []),
    undated: rows.find((row) => row.year === null)?.count ?? 0,
  };
}

/** Everything someone started, finished or scored. */
export async function getStarted(
  userId: string,
  kind: MediaKind,
): Promise<StatsRow[]> {
  return requireDb()
    .select({ mediaId: listEntry.mediaId, ...ENTRY_FIELDS })
    .from(listEntry)
    .where(
      and(
        eq(listEntry.userId, userId),
        eq(listEntry.kind, kind),
        or(
          gt(listEntry.progress, 0),
          isNotNull(listEntry.score),
          eq(listEntry.status, "completed"),
        ),
      ),
    )
    .orderBy(listEntry.mediaId);
}

/** Completed anime without a date or with one in that year, and those dates. */
export async function getDatable(
  userId: string,
  year: number,
): Promise<Map<number, string | null>> {
  const rows = await requireDb()
    .select({ mediaId: listEntry.mediaId, finishedOn: listEntry.finishedOn })
    .from(listEntry)
    .where(
      and(
        isCompletedAnime(userId),
        or(isNull(listEntry.finishedOn), inYear(year)),
      ),
    )
    .orderBy(listEntry.mediaId);
  return new Map(rows.map((row) => [row.mediaId, row.finishedOn]));
}

export type ImportedRow = {
  mediaId: number;
  entry: ListEntry;
  /** Null when the other site doesn't say. */
  finishedOn: string | null;
  updatedAt: Date;
};

/** Keeps each statement well under Postgres's limit on parameters. */
const ROWS_PER_INSERT = 1000;

/**
 * Adds many anime or manga at once. Without replace, ones already on the list only
 * get the date they were finished on, if that was missing.
 */
export async function saveImported(
  userId: string,
  kind: MediaKind,
  imported: ImportedRow[],
  replace: boolean,
): Promise<{ added: number; updated: number; kept: number; dated: number }> {
  let added = 0;
  let updated = 0;
  let dated = 0;
  // Postgres refuses to change a row twice at once.
  const unique = [
    ...new Map(imported.map((row) => [row.mediaId, row])).values(),
  ];
  for (let i = 0; i < unique.length; i += ROWS_PER_INSERT) {
    const insert = requireDb()
      .insert(listEntry)
      .values(
        unique
          .slice(i, i + ROWS_PER_INSERT)
          .map(({ mediaId, entry, finishedOn, updatedAt }) => ({
            userId,
            kind,
            mediaId,
            ...entry,
            finishedOn: entry.status === "completed" ? finishedOn : null,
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
              finishedOn: sql`case
                when excluded.status <> 'completed' then null
                when ${listEntry.status} = 'completed'
                  then coalesce(excluded.finished_on, ${listEntry.finishedOn})
                else excluded.finished_on end`,
              updatedAt: sql`excluded.updated_at`,
            },
          })
        : insert.onConflictDoUpdate({
            target: [listEntry.userId, listEntry.mediaId],
            set: { finishedOn: sql`excluded.finished_on` },
            setWhere: and(
              eq(listEntry.status, "completed"),
              isNull(listEntry.finishedOn),
              isNotNull(sql`excluded.finished_on`),
            ),
          })
    )
      // Postgres leaves xmax at 0 on rows that weren't there before.
      .returning({ isNew: sql<boolean>`xmax = 0` });
    const fresh = saved.filter((row) => row.isNew).length;
    added += fresh;
    if (replace) updated += saved.length - fresh;
    else dated += saved.length - fresh;
  }
  return { added, updated, kept: unique.length - added - updated, dated };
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
  today = finishDay(null),
  /** Only from this progress on, when given. */
  from?: number,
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
      finishedOn: length
        ? sql`case when ${next} >= ${length} then ${today}::date end`
        : undefined,
      updatedAt: new Date(),
    })
    .where(
      and(
        isEntry(userId, mediaId),
        eq(listEntry.status, "watching"),
        length ? sql`${listEntry.progress} < ${length}` : undefined,
        from === undefined ? undefined : eq(listEntry.progress, from),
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
      finishedOn: null,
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

/**
 * The anime someone is watching, latest first. Also those they completed in the
 * last hour, so finishing one doesn't change what AniList is asked for.
 */
export async function getWatching(
  userId: string,
  limit: number,
): Promise<{ mediaId: number; progress: number; status: ListStatus }[]> {
  return requireDb()
    .select({
      mediaId: listEntry.mediaId,
      progress: listEntry.progress,
      status: listEntry.status,
    })
    .from(listEntry)
    .where(
      and(
        eq(listEntry.userId, userId),
        eq(listEntry.kind, "anime"),
        or(
          eq(listEntry.status, "watching"),
          and(
            eq(listEntry.status, "completed"),
            sql`${listEntry.updatedAt} > now() - interval '1 hour'`,
            // Rating an old one changes it too. Days differ between places.
            sql`${listEntry.finishedOn} >= current_date - 1`,
          ),
        ),
      ),
    )
    .orderBy(
      sql`${listEntry.status} = 'watching' desc`,
      desc(listEntry.updatedAt),
      listEntry.mediaId,
    )
    .limit(limit);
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
