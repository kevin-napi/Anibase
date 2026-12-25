import { sql } from "drizzle-orm";
import { moderator } from "@/db/schema";

export type StaffRole = "owner" | "admin" | "moderator";

/** For queries that left join `moderator`. Null for everyone else. */
export const STAFF_ROLE = sql<StaffRole | null>`case
  when ${moderator.isOwner} then 'owner'
  when ${moderator.isAdmin} then 'admin'
  when ${moderator.userId} is not null then 'moderator'
end`;

/** Along with muting staff, all that moderators can't do. */
export const canGive = (role: StaffRole | null | undefined): boolean =>
  role === "owner" || role === "admin";

/** The roles that owners give at /moderation/staff. They're owners by hand. */
export const GIVEN_ROLES = ["moderator", "admin"] as const;
export type GivenRole = (typeof GIVEN_ROLES)[number];

export const isGivenRole = (role: unknown): role is GivenRole =>
  GIVEN_ROLES.some((given) => given === role);

/**
 * Whether someone may mute staff and lift that again. Admins can't while
 * they're muted themselves, or they'd lift their own.
 */
export const canMute = (
  role: StaffRole | null | undefined,
  isMuted: boolean,
): boolean => role === "owner" || (role === "admin" && !isMuted);

/** What can be done about someone. Nobody can ban staff, nor mute an owner. */
export function sanctionFor(
  role: StaffRole | null,
  mayMute: boolean,
): "ban" | "mute" | null {
  if (role === null) return "ban";
  return mayMute && isGivenRole(role) ? "mute" : null;
}
