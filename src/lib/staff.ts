import { sql } from "drizzle-orm";
import { moderator } from "@/db/schema";

export type StaffRole = "owner" | "admin" | "moderator";

/** For queries that left join `moderator`. Null for everyone else. */
export const STAFF_ROLE = sql<StaffRole | null>`case
  when ${moderator.isOwner} then 'owner'
  when ${moderator.isAdmin} then 'admin'
  when ${moderator.userId} is not null then 'moderator'
end`;

/** Moderators can do everything else that admins can. */
export const canGive = (role: StaffRole | null | undefined): boolean =>
  role === "owner" || role === "admin";
