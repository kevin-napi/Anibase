import "server-only";
import { and, count, eq, gt, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { recapLog } from "@/db/schema";
import { getRecapMedia } from "./anilist";
import { getFinished, getFinishYears } from "./list-data";
import { orNull } from "./list-load";
import { getYearStreak } from "./loot-data";
import { makeRecap, pickYear } from "./recap";

const DAY = 24 * 60 * 60 * 1000;
/** Drawing one takes a server a second or two. */
export const POSTERS_PER_DAY = 30;

/** Counts a poster before it's drawn. False when someone had enough for a day. */
export async function startPoster(userId: string): Promise<boolean> {
  const db = getDb();
  if (!db) throw new Error("DATABASE_URL is not set");
  return db.transaction(async (tx) => {
    // One at a time per person, so the limit can't be raced past.
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtextextended('recap ' || ${userId}::text, 0))`,
    );
    const [{ recent }] = await tx
      .select({ recent: count() })
      .from(recapLog)
      .where(
        and(
          eq(recapLog.userId, userId),
          gt(recapLog.createdAt, new Date(Date.now() - DAY)),
        ),
      );
    if (recent >= POSTERS_PER_DAY) return false;
    await tx.insert(recapLog).values({ userId });
    return true;
  });
}

/** Someone's year in anime. The recap is null when AniList isn't responding. */
export async function loadRecap(userId: string, asked: unknown) {
  const { years, undated } = await getFinishYears(userId);
  const { year, choices } = pickYear(asked, years);
  const [rows, streak] = await Promise.all([
    getFinished(userId, year),
    getYearStreak(userId, year),
  ]);
  const media = await orNull(getRecapMedia(rows.map((row) => row.mediaId)));
  return {
    year,
    choices,
    undated,
    streak,
    recap: media && makeRecap(rows, media),
  };
}
