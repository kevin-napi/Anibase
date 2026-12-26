import "server-only";
import { and, eq, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { ban, moderator, profile, uploader } from "@/db/schema";
import type { CurrentBan } from "./ban";
import {
  changeBans,
  findBans,
  getBan,
  isActive,
  isOver,
  type Tx,
} from "./ban-data";
import { deleteUpload } from "./picture-data";
import { getStaffRole } from "./report-data";
import {
  canMute,
  sanctionFor,
  STAFF_ROLE,
  type GivenRole,
  type StaffRole,
} from "./staff";

function requireDb() {
  const db = getDb();
  if (!db) throw new Error("DATABASE_URL is not set");
  return db;
}

export type StaffMember = {
  userId: string;
  role: StaffRole;
  /** Null without a public profile. */
  handle: string | null;
  name: string | null;
  /** Only their own, not one through a login that was someone else's. */
  ban: Pick<CurrentBan, "until" | "isMute"> | null;
};

/** The whole team, highest role first. */
export async function getStaff(): Promise<StaffMember[]> {
  const rows = await requireDb()
    .select({
      userId: moderator.userId,
      role: sql<StaffRole>`${STAFF_ROLE}`,
      handle: profile.handle,
      name: profile.name,
      // In this order: the whole ban is null if the first is, and until is null
      // for one that's for good.
      ban: { isMute: ban.isMute, until: ban.until },
    })
    .from(moderator)
    .leftJoin(profile, eq(profile.userId, moderator.userId))
    .leftJoin(ban, and(eq(ban.userId, moderator.userId), isActive()))
    .orderBy(
      sql`${moderator.isOwner} desc, ${moderator.isAdmin} desc, lower(${profile.name}), ${moderator.userId}`,
    );
  return rows;
}

/** Whether someone may mute staff now, for what a page shows. */
export async function mayMute(userId: string): Promise<boolean> {
  const role = await getStaffRole(userId);
  if (!canMute(role, false)) return false;
  return canMute(role, (await getBan(userId)) !== null);
}

const NOT_OWNER = "Only owners can do that.";

const roleOf = async (tx: Tx, userId: string): Promise<StaffRole | null> => {
  const [row] = await tx
    .select({ role: STAFF_ROLE })
    .from(moderator)
    .where(eq(moderator.userId, userId));
  return row?.role ?? null;
};

// These two take turns with bans, so nobody is banned while they get a role.
// They return what's wrong, if anything.

/** Gives someone on the team another role, or takes it away with null. */
export async function changeRole(
  ownerId: string,
  userId: string,
  role: GivenRole | null,
): Promise<string | null> {
  return changeBans(async (tx) => {
    if ((await roleOf(tx, ownerId)) !== "owner") return NOT_OWNER;
    const current = await roleOf(tx, userId);
    if (userId === ownerId) return "You can't change your own role.";
    if (!current) return "They aren't staff any more. Reload the page.";
    if (current === "owner") return "Owners can't be changed here.";
    // Owners are made by hand, which could happen right now.
    const isThem = and(
      eq(moderator.userId, userId),
      eq(moderator.isOwner, false),
    );
    if (role) {
      await tx
        .update(moderator)
        .set({ isAdmin: role === "admin" })
        .where(isThem);
    } else {
      // A mute goes on without the role, as if it were a ban.
      await tx.delete(moderator).where(isThem);
    }
    return null;
  });
}

export async function addStaff(
  ownerId: string,
  handle: string,
  role: GivenRole,
): Promise<string | null> {
  return changeBans(async (tx) => {
    if ((await roleOf(tx, ownerId)) !== "owner") return NOT_OWNER;
    const [person] = await tx
      .select({ userId: profile.userId })
      .from(profile)
      .where(eq(profile.handle, handle));
    if (!person) return "Nobody has that username.";
    const { userId } = person;
    if (await roleOf(tx, userId)) {
      return "They're staff already. Change their role in the list.";
    }
    const { bans } = await findBans(tx, userId);
    const current = bans.find((row) => !isOver(row));
    if (current) {
      return current.isMute
        ? "They're still muted. Lift that first."
        : "They're banned. Lift the ban first.";
    }
    await tx.insert(moderator).values({ userId, isAdmin: role === "admin" });
    return null;
  });
}

export type Uploader = {
  userId: string;
  /** Null without a public profile. */
  handle: string | null;
  name: string | null;
};

/** Who owners allowed to upload pictures. Owners themselves always can. */
export const getUploaders = (): Promise<Uploader[]> =>
  requireDb()
    .select({
      userId: uploader.userId,
      handle: profile.handle,
      name: profile.name,
    })
    .from(uploader)
    .leftJoin(profile, eq(profile.userId, uploader.userId))
    .orderBy(sql`lower(${profile.name})`, uploader.userId);

export async function allowUploads(
  ownerId: string,
  handle: string,
): Promise<string | null> {
  return changeBans(async (tx) => {
    if ((await roleOf(tx, ownerId)) !== "owner") return NOT_OWNER;
    const [person] = await tx
      .select({ userId: profile.userId })
      .from(profile)
      .where(eq(profile.handle, handle));
    if (!person) return "Nobody has that username.";
    if ((await roleOf(tx, person.userId)) === "owner") {
      return "Owners can always upload pictures.";
    }
    const added = await tx
      .insert(uploader)
      .values(person)
      .onConflictDoNothing()
      .returning({ userId: uploader.userId });
    return added.length > 0 ? null : "They can upload pictures already.";
  });
}

/** Only stops new uploads: the picture they have stays. */
export async function stopUploads(
  ownerId: string,
  userId: string,
): Promise<string | null> {
  return changeBans(async (tx) => {
    if ((await roleOf(tx, ownerId)) !== "owner") return NOT_OWNER;
    await tx.delete(uploader).where(eq(uploader.userId, userId));
    return null;
  });
}

/**
 * Takes an uploaded picture off someone's profile. The same people can do that
 * as can ban or mute them. Returns what's wrong, if anything.
 */
export async function removePicture(
  actorId: string,
  userId: string,
  pictureId: string,
): Promise<string | null> {
  return changeBans(async (tx) => {
    const actorRole = await roleOf(tx, actorId);
    if (!actorRole) return "Only moderators can do that.";
    if (userId === actorId) return "Change your own picture on your profile.";
    const role = await roleOf(tx, userId);
    // Not getBan, which would wait for this change to be done.
    const { bans } = await findBans(tx, actorId);
    const isMuted = bans.some((row) => !isOver(row));
    if (!sanctionFor(role, canMute(actorRole, isMuted))) {
      if (role === "owner") return "An owner's picture can't be removed.";
      return canMute(actorRole, false)
        ? "You can't do that while you're muted yourself."
        : "Only admins and owners can do that to staff.";
    }
    return (await deleteUpload(tx, userId, pictureId))
      ? null
      : "They don't use that picture any more. Reload the page.";
  });
}
