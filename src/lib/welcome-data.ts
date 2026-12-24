import { and, eq, gt, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { user } from "@/db/schema";

/** How long someone counts as new. */
export const NEW_DAYS = 30;

/** The first things to do on the site, and which of them are done. */
export type Stops = { list: boolean; box: boolean; passport: boolean };

/** Null for people who aren't new, or who have done everything. */
export async function getStops(
  userId: string,
  now: Date,
): Promise<Stops | null> {
  const db = getDb();
  if (!db) return null;
  const since = new Date(now.getTime() - NEW_DAYS * 86_400_000);
  const has = (table: string) =>
    sql`exists (select 1 from ${sql.identifier(table)} where user_id = ${userId})`.mapWith(
      Boolean,
    );
  const [stops] = await db
    .select({
      list: has("list_entry"),
      box: has("loot_box"),
      passport: has("profile"),
    })
    .from(user)
    .where(and(eq(user.id, userId), gt(user.createdAt, since)));
  if (!stops || (stops.list && stops.box && stops.passport)) return null;
  return stops;
}
