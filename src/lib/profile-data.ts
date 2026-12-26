import "server-only";
import { and, desc, eq, isNull } from "drizzle-orm";
import { getDb } from "@/db";
import { listEntry, lootCharacter, profile, user } from "@/db/schema";
import { getCharactersByIds } from "./anilist";
import type { ListEntry } from "./list";
import { FAVORITE_COLUMNS } from "./passport-data";
import {
  parsePicture,
  uploadHref,
  type Favorites,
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
  ...FAVORITE_COLUMNS,
  showList: profile.showList,
  showCollection: profile.showCollection,
};

type ProfileRow = Omit<Profile, "picture" | "favorites"> &
  Favorites & { picture: string };

const toProfile = <T extends ProfileRow>({
  anime,
  manga,
  characters,
  voices,
  ...row
}: T) => ({
  ...row,
  picture: parsePicture(row.picture),
  favorites: { anime, manga, characters, voices },
});

export async function getOwnProfile(userId: string): Promise<Profile | null> {
  const [row] = await requireDb()
    .select(PROFILE_FIELDS)
    .from(profile)
    .where(eq(profile.userId, userId));
  return row ? toProfile(row) : null;
}

export type PublicProfile = Profile & {
  userId: string;
  /** Only used when the owner chose to show it. */
  loginImage: string | null;
  /** When they made their account. */
  joinedAt: Date;
};

export async function getProfileByHandle(
  handle: string,
): Promise<PublicProfile | null> {
  const [row] = await requireDb()
    .select({
      ...PROFILE_FIELDS,
      userId: profile.userId,
      loginImage: user.image,
      joinedAt: user.createdAt,
    })
    .from(profile)
    .innerJoin(user, eq(user.id, profile.userId))
    .where(eq(profile.handle, handle));
  if (!row) return null;
  const found = toProfile(row);
  const loginImage = found.picture.from === "login" ? row.loginImage : null;
  return { ...found, loginImage };
}

/** Whose list everyone may see. Null for people who hide theirs. */
export async function getListOwner(
  handle: string,
): Promise<PublicProfile | null> {
  const owner = await getProfileByHandle(handle);
  return owner?.showList ? owner : null;
}

/** The address of a profile picture; null means show an initial. */
export async function pictureUrl(
  picture: Picture,
  loginImage: string | null,
): Promise<string | null> {
  if (picture.from === "login") return loginImage;
  if (picture.from === "initial") return null;
  if (picture.from === "upload") return uploadHref(picture.id);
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
    if (picture.from === "upload") return uploadHref(picture.id);
    return characters.get(picture.id)?.image ?? null;
  });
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
