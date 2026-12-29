import "server-only";
import {
  and,
  arrayContains,
  count,
  countDistinct,
  eq,
  isNotNull,
  isNull,
  not,
  or,
  sql,
  sum,
} from "drizzle-orm";
import { getDb } from "@/db";
import {
  friendship,
  listEntry,
  lootBox,
  lootCharacter,
  post,
  profile,
  profilePicture,
  review,
  topic,
} from "@/db/schema";
import type { BadgeFacts, CollectionFacts, ListFacts } from "./badges";
import { otherOf } from "./friend-data";
import { longestStreak } from "./loot";
import {
  eachKind,
  FAVORITE_KINDS,
  MAX_FAVORITES,
  mergeFavorites,
  pictureValue,
  type FavoriteKind,
  type Favorites,
  type Profile,
  type ProfileInput,
} from "./profile";
import type { MediaKind } from "./types";

// The parts of a profile that don't need AniList, so that tests can load them.

function requireDb() {
  const db = getDb();
  if (!db) throw new Error("DATABASE_URL is not set");
  return db;
}

export const FAVORITE_COLUMNS = {
  anime: profile.favorites,
  manga: profile.favoriteManga,
  characters: profile.favoriteCharacters,
  voices: profile.favoriteVoices,
};

const toRow = ({ anime, manga, characters, voices }: Partial<Favorites>) => ({
  favorites: anime,
  favoriteManga: manga,
  favoriteCharacters: characters,
  favoriteVoices: voices,
});

/** Returns false when someone else has the username. */
export async function saveProfile(
  userId: string,
  {
    picture,
    isNewPicture,
    favorites,
    favoritesBefore,
    ...values
  }: ProfileInput,
): Promise<boolean> {
  try {
    await requireDb().transaction(async (tx) => {
      const [saved] = await tx
        .select({ ...FAVORITE_COLUMNS, picture: profile.picture })
        .from(profile)
        .where(eq(profile.userId, userId))
        .for("update");
      const merged = eachKind((kind) =>
        saved
          ? mergeFavorites(favoritesBefore[kind], favorites[kind], saved[kind])
          : favorites[kind],
      );
      // Uploads and pictures from a gallery are chosen elsewhere, so the form can
      // just keep them. They may also have changed since it was opened.
      const isKept =
        !isNewPicture ||
        picture.from === "upload" ||
        (picture.from === "character" && picture.galleryId !== undefined);
      const row = {
        ...values,
        ...toRow(merged),
        picture: isKept
          ? (saved?.picture ?? "initial")
          : pictureValue(picture),
      };
      await tx
        .insert(profile)
        .values({ userId, ...row })
        .onConflictDoUpdate({
          target: profile.userId,
          set: { ...row, updatedAt: new Date() },
        });
      if (!isKept) {
        await tx
          .delete(profilePicture)
          .where(eq(profilePicture.userId, userId));
      }
    });
    return true;
  } catch (error) {
    // Postgres' code for a duplicate; Drizzle wraps the original error.
    const cause = error instanceof Error ? error.cause : null;
    if (cause && (cause as { code?: string }).code === "23505") return false;
    throw error;
  }
}

/**
 * Adds a favorite as the last one, or takes it away. Callers check that it
 * exists and is of that kind.
 */
export async function setFavorite(
  userId: string,
  kind: FavoriteKind,
  id: number,
  isFavorite: boolean,
): Promise<"saved" | "full" | "no profile"> {
  const db = requireDb();
  const column = FAVORITE_COLUMNS[kind];
  const isOwn = eq(profile.userId, userId);
  const change = (list: ReturnType<typeof sql>) => ({
    ...toRow({ [kind]: list }),
    updatedAt: new Date(),
  });
  if (!isFavorite) {
    await db
      .update(profile)
      .set(change(sql`array_remove(${column}, ${id}::integer)`))
      .where(isOwn);
    return "saved";
  }
  // In one statement, so that quick clicks can't add a sixth.
  await db
    .update(profile)
    .set(change(sql`array_append(${column}, ${id}::integer)`))
    .where(
      and(
        isOwn,
        not(arrayContains(column, [id])),
        sql`cardinality(${column}) < ${MAX_FAVORITES}`,
      ),
    );
  const [saved] = await db.select({ ids: column }).from(profile).where(isOwn);
  if (!saved) return "no profile";
  return saved.ids.includes(id) ? "saved" : "full";
}

export type ListStats = ListFacts & { averageScore: number | null };

async function getListStats(userId: string): Promise<ListStats> {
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
      rated: count(listEntry.score),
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

async function getCollectionFacts(userId: string): Promise<CollectionFacts> {
  const db = requireDb();
  const days = db
    .select({
      days: sql<
        string[]
      >`coalesce(array_agg(${lootBox.day}::text order by ${lootBox.day} desc), '{}')`.as(
        "days",
      ),
    })
    .from(lootBox)
    // Days with only gifts don't make a streak.
    .where(and(eq(lootBox.userId, userId), isNotNull(lootBox.openedAt)))
    .as("boxes");
  const cards = db
    .select({
      characters: countDistinct(lootCharacter.characterId).as("characters"),
      headliners: count(
        sql`case when ${lootCharacter.rarity} = 'headliner' and not ${lootCharacter.isPicked} then 1 end`,
      ).as("headliners"),
    })
    .from(lootCharacter)
    .where(eq(lootCharacter.userId, userId))
    .as("cards");
  const [row] = await db
    .select({
      days: days.days,
      characters: cards.characters,
      headliners: cards.headliners,
    })
    .from(days)
    .crossJoin(cards);
  return {
    longestStreak: longestStreak(row.days),
    characters: row.characters,
    headliners: row.headliners,
  };
}

async function getOpenFacts(userId: string) {
  const db = requireDb();
  const reviews = db
    .select({ reviews: count().as("reviews") })
    .from(review)
    .where(and(eq(review.userId, userId), isNull(review.removedAt)))
    .as("own_reviews");
  const posts = db
    .select({ posts: count().as("posts") })
    .from(post)
    .innerJoin(topic, eq(topic.id, post.topicId))
    .where(
      and(
        eq(post.userId, userId),
        isNull(post.removedAt),
        isNull(topic.removedAt),
      ),
    )
    .as("own_posts");
  const friends = db
    .select({ friends: count().as("friends") })
    .from(friendship)
    // Friends who took their profile down are hidden, also from their friends.
    .innerJoin(profile, eq(profile.userId, otherOf(userId)))
    .where(
      and(
        or(eq(friendship.fromId, userId), eq(friendship.toId, userId)),
        isNotNull(friendship.acceptedAt),
      ),
    )
    .as("own_friends");
  const [row] = await db
    .select({
      reviews: reviews.reviews,
      posts: posts.posts,
      friends: friends.friends,
    })
    .from(reviews)
    .crossJoin(posts)
    .crossJoin(friends);
  return row;
}

type Owner = Pick<Profile, "favorites" | "showList" | "showCollection"> & {
  userId: string;
  joinedAt: Date;
};

/**
 * What someone's numbers and badges come from. What they hide isn't even
 * looked up, unless it's for themselves.
 */
export async function getBadgeFacts(
  { userId, favorites, joinedAt, showList, showCollection }: Owner,
  viewer: "owner" | "everyone",
): Promise<BadgeFacts & { list: ListStats | null }> {
  const isOwner = viewer === "owner";
  const [open, list, collection] = await Promise.all([
    getOpenFacts(userId),
    isOwner || showList ? getListStats(userId) : null,
    isOwner || showCollection ? getCollectionFacts(userId) : null,
  ]);
  return {
    ...open,
    joinedAt,
    favoriteKinds: FAVORITE_KINDS.filter((kind) => favorites[kind].length > 0)
      .length,
    list,
    collection,
  };
}
