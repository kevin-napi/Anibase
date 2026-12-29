import "server-only";
import { randomBytes } from "node:crypto";
import { and, count, eq, gt, ne, sql, sum } from "drizzle-orm";
import { getDb } from "@/db";
import {
  moderator,
  profile,
  profilePicture,
  uploader,
  uploadLog,
} from "@/db/schema";
import type { Tx } from "./ban-data";
import { pictureValue } from "./profile";

// Profile pictures that people uploaded. Everyone has one at most, and only
// while their profile uses it, so whatever takes it out of use deletes it.

function requireDb() {
  const db = getDb();
  if (!db) throw new Error("DATABASE_URL is not set");
  return db;
}

const DAY = 24 * 60 * 60 * 1000;
export const UPLOADS_PER_DAY = 20;
export const GALLERY_UPLOADS_PER_DAY = 100;
/** Pictures share the database's space, so they must never fill it. */
const MAX_TOTAL_BYTES = 50 * 1024 * 1024;

export const NOT_ALLOWED = "You can't upload pictures.";

/**
 * Whether an owner allowed it. All staff can add to galleries. Bans are checked
 * apart from this.
 */
export const canUpload = (userId: string, isGallery = false) =>
  isAllowed(requireDb(), userId, isGallery);

export async function isAllowed(
  db: Pick<ReturnType<typeof requireDb>, "select">,
  userId: string,
  isGallery = false,
): Promise<boolean> {
  const allowed = db
    .select({ userId: uploader.userId })
    .from(uploader)
    .where(eq(uploader.userId, userId));
  const staff = db
    .select({ userId: moderator.userId })
    .from(moderator)
    .where(
      and(
        eq(moderator.userId, userId),
        isGallery ? undefined : eq(moderator.isOwner, true),
      ),
    );
  return (await allowed.unionAll(staff)).length > 0;
}

/**
 * Counts an upload before any work goes into it. Returns why it can't go on, if
 * anything.
 */
export async function startUpload(
  userId: string,
  isGallery = false,
): Promise<string | null> {
  const limit = isGallery ? GALLERY_UPLOADS_PER_DAY : UPLOADS_PER_DAY;
  return requireDb().transaction(async (tx) => {
    // One at a time per person, so the limit can't be raced past.
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtextextended('upload ' || ${userId}::text, 0))`,
    );
    if (!(await isAllowed(tx, userId, isGallery))) return NOT_ALLOWED;
    const [{ recent }] = await tx
      .select({ recent: count() })
      .from(uploadLog)
      .where(
        and(
          eq(uploadLog.userId, userId),
          eq(uploadLog.isGallery, isGallery),
          gt(uploadLog.createdAt, new Date(Date.now() - DAY)),
        ),
      );
    if (recent >= limit) {
      return `You can upload ${limit} pictures a day. Try tomorrow.`;
    }
    await tx.insert(uploadLog).values({ userId, isGallery });
    return null;
  });
}

/**
 * Puts a picture on someone's profile, in place of the one they had. Returns
 * what's wrong, if anything.
 */
export async function saveUpload(
  userId: string,
  data: Buffer,
): Promise<string | null> {
  return requireDb().transaction(async (tx) => {
    // The profile first, like everything else that changes both.
    const [own] = await tx
      .select({ userId: profile.userId })
      .from(profile)
      .where(eq(profile.userId, userId))
      .for("update");
    if (!own) return "Create your public profile first.";
    // An owner may have stopped them just now.
    if (!(await isAllowed(tx, userId))) return NOT_ALLOWED;
    // A few at the same moment could go a little over, which doesn't hurt.
    const [{ used }] = await tx
      .select({ used: sum(profilePicture.size).mapWith(Number) })
      .from(profilePicture)
      .where(ne(profilePicture.userId, userId));
    if ((used ?? 0) + data.length > MAX_TOTAL_BYTES) {
      console.error("Profile pictures have used up their space");
      return "Anistub has no room for more pictures right now.";
    }
    const id = randomBytes(16).toString("base64url");
    const row = { id, type: "image/webp", size: data.length, data };
    await tx
      .insert(profilePicture)
      .values({ userId, ...row })
      .onConflictDoUpdate({
        target: profilePicture.userId,
        set: { ...row, createdAt: new Date() },
      });
    await tx
      .update(profile)
      .set({
        picture: pictureValue({ from: "upload", id }),
        updatedAt: new Date(),
      })
      .where(eq(profile.userId, userId));
    return null;
  });
}

/** False if they don't use that picture any more. */
export async function deleteUpload(
  tx: Tx,
  userId: string,
  id: string,
): Promise<boolean> {
  const changed = await tx
    .update(profile)
    .set({ picture: "initial", updatedAt: new Date() })
    .where(
      and(
        eq(profile.userId, userId),
        eq(profile.picture, pictureValue({ from: "upload", id })),
      ),
    )
    .returning({ userId: profile.userId });
  if (changed.length === 0) return false;
  await tx.delete(profilePicture).where(eq(profilePicture.userId, userId));
  return true;
}

export async function getUpload(id: string) {
  const [row] = await requireDb()
    .select({ type: profilePicture.type, data: profilePicture.data })
    .from(profilePicture)
    .where(eq(profilePicture.id, id));
  return row ?? null;
}
