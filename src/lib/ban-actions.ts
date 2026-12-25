"use server";

import { refresh } from "next/cache";
import { getCurrentUser } from "./auth";
import { parseBan, parseMute, type BanLength } from "./ban";
import { deleteBan, getPerson, saveBan, saveMute } from "./ban-data";
import { isRowId } from "./forum";
import { PostError } from "./forum-data";
import { banPostWriter } from "./kept-data";
import { banWriter } from "./message-data";
import { isModerator } from "./report-data";

const NOT_MODERATOR = { error: "Only moderators can do that." };
const GONE = { error: "They've deleted their account." };
const FAILED = { error: "That didn't save. Please try again." };

/** Who's asking, if that's a moderator, about someone who could exist. */
async function getAllowed(userId: unknown): Promise<string | null> {
  const user = await getCurrentUser();
  return user && typeof userId === "string" && (await isModerator(user.id))
    ? user.id
    : null;
}

export async function banPerson(
  userId: string,
  length: BanLength,
  reason: string,
): Promise<{ error?: string }> {
  try {
    if (!(await getAllowed(userId))) return NOT_MODERATOR;
    const ban = parseBan(length, reason, new Date());
    if ("error" in ban) return ban;
    if (!(await getPerson(userId))) return GONE;
    const error = await saveBan(userId, ban);
    if (error) return { error };
    refresh();
    return {};
  } catch (error) {
    console.error("Could not save a ban", error);
    return FAILED;
  }
}

/** For staff, who can't be banned. */
export async function mutePerson(
  userId: string,
  length: BanLength,
  reason: string,
): Promise<{ error?: string }> {
  try {
    const actorId = await getAllowed(userId);
    if (!actorId) return NOT_MODERATOR;
    const mute = parseMute(length, reason, new Date());
    if ("error" in mute) return mute;
    if (!(await getPerson(userId))) return GONE;
    // Also checks that they may, along with the change itself.
    const error = await saveMute(actorId, userId, mute);
    if (error) return { error };
    refresh();
    return {};
  } catch (error) {
    console.error("Could not save a mute", error);
    return FAILED;
  }
}

/** For reported messages from people who deleted their account. */
export async function banMessageWriter(
  messageId: number,
  length: BanLength,
  reason: string,
): Promise<{ error?: string }> {
  try {
    const user = await getCurrentUser();
    if (!user || !(await isModerator(user.id))) return NOT_MODERATOR;
    if (!isRowId(messageId)) return FAILED;
    const ban = parseBan(length, reason, new Date());
    if ("error" in ban) return ban;
    await banWriter(messageId, ban);
    refresh();
    return {};
  } catch (error) {
    if (error instanceof PostError) return { error: error.message };
    console.error("Could not save a ban", error);
    return FAILED;
  }
}

/** For reported posts and reviews from people who deleted their account. */
export async function banKeptPostWriter(
  keptPostId: number,
  length: BanLength,
  reason: string,
): Promise<{ error?: string }> {
  try {
    const user = await getCurrentUser();
    if (!user || !(await isModerator(user.id))) return NOT_MODERATOR;
    if (!isRowId(keptPostId)) return FAILED;
    const ban = parseBan(length, reason, new Date());
    if ("error" in ban) return ban;
    const error = await banPostWriter(keptPostId, ban);
    if (error) return { error };
    refresh();
    return {};
  } catch (error) {
    console.error("Could not save a ban", error);
    return FAILED;
  }
}

/** Lifts mutes as well. */
export async function unbanPerson(userId: string): Promise<{ error?: string }> {
  try {
    const actorId = await getAllowed(userId);
    if (!actorId) return NOT_MODERATOR;
    const error = await deleteBan(actorId, userId);
    if (error) return { error };
    refresh();
    return {};
  } catch (error) {
    console.error("Could not lift a ban", error);
    return FAILED;
  }
}
