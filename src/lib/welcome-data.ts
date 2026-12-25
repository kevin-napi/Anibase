import { and, eq, gt, isNotNull, sql } from "drizzle-orm";
import { cookies } from "next/headers";
import { unstable_rethrow } from "next/navigation";
import { getDb } from "@/db";
import { lootBox, profile, user } from "@/db/schema";
import { getCurrentUser } from "./auth";
import { NEW_DAYS, WELCOME_COOKIE, type Stops } from "./welcome";

export type Welcomed = {
  /** The one they chose for the site, if they did. */
  name: string;
  stops: Stops;
};

/** Null for people who aren't new, or who have done everything. */
export async function getWelcome(
  userId: string,
  now: Date,
): Promise<Welcomed | null> {
  const db = getDb();
  if (!db) return null;
  const since = new Date(now.getTime() - NEW_DAYS * 86_400_000);
  const has = (table: string) =>
    sql`exists (select 1 from ${sql.identifier(table)} where user_id = ${userId})`.mapWith(
      Boolean,
    );
  const [row] = await db
    .select({
      name: user.name,
      chosenName: profile.name,
      list: has("list_entry"),
      box: sql`exists (select 1 from ${lootBox} where ${lootBox.userId} = ${userId} and ${lootBox.openedAt} is not null)`.mapWith(
        Boolean,
      ),
      passport: isNotNull(profile.userId).mapWith(Boolean),
    })
    .from(user)
    .leftJoin(profile, eq(profile.userId, user.id))
    .where(and(eq(user.id, userId), gt(user.createdAt, since)));
  if (!row) return null;
  const { name, chosenName, ...stops } = row;
  if (stops.list && stops.box && stops.passport) return null;
  return { name: chosenName ?? name, stops };
}

/** The card would move a page that people are already reading after this. */
const PATIENCE = 1_000;

/** Who to welcome, if anyone. Never fails, and never takes long. */
export async function loadWelcome(now: Date): Promise<Welcomed | null> {
  let timer: NodeJS.Timeout | undefined;
  const tooLate = new Promise<null>((resolve) => {
    timer = setTimeout(resolve, PATIENCE, null);
  });
  const load = async () => {
    const user = await getCurrentUser();
    if (!user) return null;
    if ((await cookies()).get(WELCOME_COOKIE)?.value === user.id) return null;
    return getWelcome(user.id, now);
  };
  try {
    return await Promise.race([load(), tooLate]);
  } catch (error) {
    unstable_rethrow(error); // Next.js signals prerendering with errors.
    console.error("Could not load the welcome", error);
    return null;
  } finally {
    clearTimeout(timer);
  }
}
