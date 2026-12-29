import "server-only";
import { randomBytes } from "node:crypto";
import { and, asc, count, eq, sql, sum } from "drizzle-orm";
import { getDb } from "@/db";
import { characterPicture, profile, profilePicture, user } from "@/db/schema";
import { MAX_GALLERY } from "./gallery";
import { isAllowed, NOT_ALLOWED } from "./picture-data";
import { pictureValue } from "./profile";
import { ownsCharacter } from "./profile-data";
import { getStaffRole } from "./report-data";

// Pictures of characters that people added, for whoever owns the card. Whatever
// changes both a picture and profiles takes the picture first, so that two at
// once can't wait for each other. Deleting an account does it the other way
// around, so they hold on to the account before that.

function requireDb() {
  const db = getDb();
  if (!db) throw new Error("DATABASE_URL is not set");
  return db;
}

/** They share the database's space, so they must never fill it. */
const MAX_TOTAL_BYTES = 150 * 1024 * 1024;

const GONE = "That picture is gone. Reload the page.";

export type GalleryPicture = {
  id: string;
  addedBy: string | null;
  /** The username of whoever added it, if they still have one. */
  handle: string | null;
};

/** Oldest first. */
export const getGallery = (characterId: number): Promise<GalleryPicture[]> =>
  requireDb()
    .select({
      id: characterPicture.id,
      addedBy: characterPicture.addedBy,
      handle: profile.handle,
    })
    .from(characterPicture)
    .leftJoin(profile, eq(profile.userId, characterPicture.addedBy))
    .where(eq(characterPicture.characterId, characterId))
    .orderBy(asc(characterPicture.createdAt), asc(characterPicture.id));

export async function getGalleryPicture(id: string) {
  const [row] = await requireDb()
    .select({ type: characterPicture.type, data: characterPicture.data })
    .from(characterPicture)
    .where(eq(characterPicture.id, id));
  return row ?? null;
}

type Tx = Parameters<
  Parameters<ReturnType<typeof requireDb>["transaction"]>[0]
>[0];

/** Has the deletion of an account wait until this is done. */
const holdAccount = (tx: Tx, userId: string) =>
  tx
    .select({ id: user.id })
    .from(user)
    .where(eq(user.id, userId))
    .for("key share");

/** Returns what's wrong, if anything. */
export async function saveGalleryPicture(
  userId: string,
  characterId: number,
  data: Buffer,
): Promise<string | null> {
  return requireDb().transaction(async (tx) => {
    // One at a time, so the limits can't be raced past.
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtextextended('gallery', 0))`,
    );
    // An owner may have stopped them just now.
    if (!(await isAllowed(tx, userId, true))) return NOT_ALLOWED;
    const [{ taken }] = await tx
      .select({ taken: count() })
      .from(characterPicture)
      .where(eq(characterPicture.characterId, characterId));
    if (taken >= MAX_GALLERY) {
      return `A character can have ${MAX_GALLERY} pictures.`;
    }
    const [{ used }] = await tx
      .select({ used: sum(characterPicture.size).mapWith(Number) })
      .from(characterPicture);
    if ((used ?? 0) + data.length > MAX_TOTAL_BYTES) {
      console.error("Galleries have used up their space");
      return "Anistub has no room for more pictures right now.";
    }
    await tx.insert(characterPicture).values({
      id: randomBytes(16).toString("base64url"),
      characterId,
      type: "image/webp",
      size: data.length,
      data,
      addedBy: userId,
    });
    return null;
  });
}

/**
 * Deletes a picture. Staff can do that, and whoever added it. Profiles with it go
 * back to the one from AniList.
 */
export async function removeGalleryPicture(
  userId: string,
  id: string,
): Promise<string | null> {
  const isStaff = (await getStaffRole(userId)) !== null;
  return requireDb().transaction(async (tx) => {
    const [found] = await tx
      .select({ addedBy: characterPicture.addedBy })
      .from(characterPicture)
      .where(eq(characterPicture.id, id));
    if (found?.addedBy) await holdAccount(tx, found.addedBy);
    const [removed] = await tx
      .delete(characterPicture)
      .where(
        and(
          eq(characterPicture.id, id),
          isStaff ? undefined : eq(characterPicture.addedBy, userId),
        ),
      )
      .returning({ characterId: characterPicture.characterId });
    if (!removed) return GONE;
    const picture = { from: "character", id: removed.characterId } as const;
    await tx
      .update(profile)
      .set({ picture: pictureValue(picture), updatedAt: new Date() })
      .where(eq(profile.picture, pictureValue({ ...picture, galleryId: id })));
    return null;
  });
}

/**
 * Makes a character someone's profile picture. Null is the one from AniList.
 * Returns what's wrong, if anything.
 */
export async function savePictureChoice(
  userId: string,
  characterId: number,
  galleryId: string | null,
): Promise<string | null> {
  if (!(await ownsCharacter(userId, characterId))) {
    return "You can only use a character from your collection.";
  }
  return requireDb().transaction(async (tx) => {
    await holdAccount(tx, userId);
    if (galleryId) {
      // Not to be removed until the profile has it.
      const [found] = await tx
        .select({ id: characterPicture.id })
        .from(characterPicture)
        .where(
          and(
            eq(characterPicture.id, galleryId),
            eq(characterPicture.characterId, characterId),
          ),
        )
        .for("share");
      if (!found) return GONE;
    }
    const changed = await tx
      .update(profile)
      .set({
        picture: pictureValue({
          from: "character",
          id: characterId,
          ...(galleryId && { galleryId }),
        }),
        updatedAt: new Date(),
      })
      .where(eq(profile.userId, userId))
      .returning({ userId: profile.userId });
    if (changed.length === 0) return "Create your public profile first.";
    // Uploads only exist while a profile uses them.
    await tx.delete(profilePicture).where(eq(profilePicture.userId, userId));
    return null;
  });
}
