import "server-only";
import { and, count, desc, eq, isNull, sql, sum } from "drizzle-orm";
import { getDb } from "@/db";
import { listEntry, lootCharacter, profile, user } from "@/db/schema";
import { getCharactersByIds } from "./anilist";
import type { ListEntry } from "./list";
import {
  parsePicture,
  pictureValue,
  type Picture,
  type Profile,
} from "./profile";
import type { MediaKind } from "./types";

function requireDb() {
  const db = getDb();
  if (!db) throw new Error("DATABASE_URL is not set");
  return db;
}

const PROFILE_FIELDS = {
  handle: profile.handle,
  name: profile.name,
  bio: profile.bio,
  picture: profile.picture,
  favorites: profile.favorites,
  showList: profile.showList,
  showCollection: profile.showCollection,
};

export async function getOwnProfile(userId: string): Promise<Profile | null> {
  const [row] = await requireDb()
    .select(PROFILE_FIELDS)
    .from(profile)
    .where(eq(profile.userId, userId));
  return row ? { ...row, picture: parsePicture(row.picture) } : null;
}

export type PublicProfile = Profile & {
  userId: string;
  /** Only used when the owner chose to show it. */
  loginImage: string | null;
};

export async function getProfileByHandle(
  handle: string,
): Promise<PublicProfile | null> {
  const [row] = await requireDb()
    .select({
      ...PROFILE_FIELDS,
      userId: profile.userId,
      loginImage: user.image,
    })
    .from(profile)
    .innerJoin(user, eq(user.id, profile.userId))
    .where(eq(profile.handle, handle));
  if (!row) return null;
  const picture = parsePicture(row.picture);
  const loginImage = picture.from === "login" ? row.loginImage : null;
  return { ...row, picture, loginImage };
}

/** The address of a profile picture; null means show an initial. */
export async function pictureUrl(
  picture: Picture,
  loginImage: string | null,
): Promise<string | null> {
  if (picture.from === "login") return loginImage;
  if (picture.from === "initial") return null;
  const characters = await getCharactersByIds([picture.id]);
  return characters.get(picture.id)?.image ?? null;
}

/** The same for several people at once, in order, in one AniList request. */
export async function pictureUrls(
  people: { picture: Picture; loginImage: string | null }[],
): Promise<(string | null)[]> {
  const ids = people.flatMap(({ picture }) =>
    picture.from === "character" ? [picture.id] : [],
  );
  const characters = await getCharactersByIds([...new Set(ids)]);
  return people.map(({ picture, loginImage }) => {
    if (picture.from === "login") return loginImage;
    if (picture.from === "initial") return null;
    return characters.get(picture.id)?.image ?? null;
  });
}

/** Returns false when someone else has the username. */
export async function saveProfile(
  userId: string,
  { picture, ...values }: Profile,
): Promise<boolean> {
  const row = { ...values, picture: pictureValue(picture) };
  try {
    await requireDb()
      .insert(profile)
      .values({ userId, ...row })
      .onConflictDoUpdate({
        target: profile.userId,
        set: { ...row, updatedAt: new Date() },
      });
    return true;
  } catch (error) {
    // Postgres' code for a duplicate; Drizzle wraps the original error.
    const cause = error instanceof Error ? error.cause : null;
    if (cause && (cause as { code?: string }).code === "23505") return false;
    throw error;
  }
}

export async function deleteProfile(userId: string) {
  await requireDb().delete(profile).where(eq(profile.userId, userId));
}

export async function ownsCharacter(userId: string, characterId: number) {
  const rows = await requireDb()
    .select({ day: lootCharacter.day })
    .from(lootCharacter)
    .where(
      and(
        eq(lootCharacter.userId, userId),
        eq(lootCharacter.characterId, characterId),
        isNull(lootCharacter.tradedAt),
      ),
    )
    .limit(1);
  return rows.length > 0;
}

export type ListStats = {
  episodes: number;
  chapters: number;
  animeCompleted: number;
  mangaCompleted: number;
  averageScore: number | null;
};

export async function getListStats(userId: string): Promise<ListStats> {
  const progress = (kind: MediaKind) =>
    sum(
      sql`case when ${listEntry.kind} = ${kind} then ${listEntry.progress} end`,
    ).mapWith(Number);
  const completed = (kind: MediaKind) =>
    count(
      sql`case when ${listEntry.kind} = ${kind} and ${listEntry.status} = 'completed' then 1 end`,
    );
  const [row] = await requireDb()
    .select({
      episodes: progress("anime"),
      chapters: progress("manga"),
      animeCompleted: completed("anime"),
      mangaCompleted: completed("manga"),
      averageScore: sql<string | null>`avg(${listEntry.score})`,
    })
    .from(listEntry)
    .where(eq(listEntry.userId, userId));
  return {
    ...row,
    episodes: row.episodes ?? 0,
    chapters: row.chapters ?? 0,
    averageScore: row.averageScore === null ? null : Number(row.averageScore),
  };
}

/** Most recently updated first, whatever the status. */
export async function getRecentEntries(
  userId: string,
  limit: number,
): Promise<(ListEntry & { kind: MediaKind; mediaId: number })[]> {
  return requireDb()
    .select({
      kind: listEntry.kind,
      mediaId: listEntry.mediaId,
      status: listEntry.status,
      score: listEntry.score,
      progress: listEntry.progress,
    })
    .from(listEntry)
    .where(eq(listEntry.userId, userId))
    .orderBy(desc(listEntry.updatedAt), listEntry.mediaId)
    .limit(limit);
}
