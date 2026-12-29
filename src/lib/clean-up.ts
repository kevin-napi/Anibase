import "server-only";
import { lt } from "drizzle-orm";
import { getDb } from "@/db";
import {
  botLog,
  recapLog,
  reportLog,
  requestLog,
  session,
  uploadLog,
} from "@/db/schema";

const DAY = 24 * 60 * 60 * 1000;

/**
 * Deletes what has no use any more: expired sign-ins, with the IP address and
 * browser in them, when people reported things, sent friend requests, uploaded
 * profile pictures or drew a recap, and what people did with Shasho's commands for the server
 * over a year ago.
 */
export async function cleanUp(now = new Date()): Promise<void> {
  const db = getDb();
  if (!db) throw new Error("DATABASE_URL is not set");
  const dayAgo = new Date(now.getTime() - DAY);
  await db.delete(session).where(lt(session.expiresAt, now));
  await db.delete(reportLog).where(lt(reportLog.createdAt, dayAgo));
  await db.delete(requestLog).where(lt(requestLog.createdAt, dayAgo));
  await db.delete(recapLog).where(lt(recapLog.createdAt, dayAgo));
  await db.delete(uploadLog).where(lt(uploadLog.createdAt, dayAgo));
  const yearAgo = new Date(now.getTime() - 365 * DAY);
  await db.delete(botLog).where(lt(botLog.createdAt, yearAgo));
}
