import "server-only";
import { between, desc, eq, getTableColumns } from "drizzle-orm";
import { cacheLife } from "next/cache";
import { getDb } from "@/db";
import { monthlyPortrait } from "@/db/schema";
import {
  guessSpotlight,
  pickSpotlight,
  twoMonthsBefore,
  type Spotlight,
} from "./spotlight";

/**
 * Who is in the logo this month. The first one picked stays, whatever is most
 * popular later. Without a database it's a guess, which can change.
 */
export async function getSpotlight(
  month: string,
  spotlights: Spotlight[],
): Promise<Spotlight | null> {
  if (!getDb()) return guessSpotlight(spotlights, month);
  return cachedSpotlight(month, spotlights);
}

/** The home page waits for this, so it can't wait for as long as a query can. */
const PATIENCE = 3_000;

/**
 * Cached, so that not every visit asks the database. It takes the month so that
 * a kept answer is never shown in the next one.
 */
async function cachedSpotlight(
  month: string,
  spotlights: Spotlight[],
): Promise<Spotlight | null> {
  "use cache: remote";
  let kept: Spotlight | null = null;
  let timer: NodeJS.Timeout | undefined;
  const tooLate = new Promise<never>((_, reject) => {
    timer = setTimeout(reject, PATIENCE, new Error("The database is slow"));
  });
  try {
    kept = await Promise.race([keepSpotlight(month, spotlights), tooLate]);
  } catch (error) {
    console.error("Could not load this month's portrait", error);
  } finally {
    clearTimeout(timer);
  }
  // Without a kept one, ask again soon.
  if (kept) cacheLife("days");
  else cacheLife("minutes");
  return kept ?? guessSpotlight(spotlights, month);
}

/** The month's saved pick, or a new one, which it saves. */
async function keepSpotlight(
  month: string,
  spotlights: Spotlight[],
): Promise<Spotlight | null> {
  const db = getDb();
  if (!db) throw new Error("DATABASE_URL is not set");
  const { month: monthColumn, ...columns } = getTableColumns(monthlyPortrait);
  const saved = await db
    .select()
    .from(monthlyPortrait)
    .where(between(monthColumn, twoMonthsBefore(month), month))
    .orderBy(desc(monthColumn));
  if (saved[0]?.month !== month) {
    const pick = pickSpotlight(
      spotlights,
      saved.map((row) => row.animeId),
    );
    if (!pick) return null;
    // Another server may have been first. Then its pick counts.
    await db
      .insert(monthlyPortrait)
      .values({ month, ...pick })
      .onConflictDoNothing();
  }
  const [spotlight] = await db
    .select(columns)
    .from(monthlyPortrait)
    .where(eq(monthColumn, month));
  return spotlight ?? null;
}
