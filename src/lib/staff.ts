import { sql } from "drizzle-orm";
import { moderator } from "@/db/schema";

export type StaffRole = "owner" | "moderator";

/** For queries that left join `moderator`. Null for everyone else. */
export const STAFF_ROLE = sql<StaffRole | null>`case
  when ${moderator.isOwner} then 'owner'
  when ${moderator.userId} is not null then 'moderator'
end`;
