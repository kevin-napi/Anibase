"use server";

import { refresh } from "next/cache";
import { getCurrentUser } from "./auth";
import { parseBan, type BanLength } from "./ban";
import {
  deleteBan,
  getPerson,
  saveBan,
  sharesModeratorLogin,
} from "./ban-data";
import { isRowId } from "./forum";
import { PostError } from "./forum-data";
import { banPostWriter } from "./kept-data";
import { banWriter } from "./message-data";
import { isModerator } from "./report-data";

const NOT_MODERATOR = { error: "Only moderators can do that." };
const FAILED = { error: "That didn't save. Please try again." };

async function isAllowed(userId: unknown): Promise<boolean> {
  const user = await getCurrentUser();
  return (
    user !== null && typeof userId === "string" && (await isModerator(user.id))
  );
}

export async function banPerson(
  userId: string,
  length: BanLength,
  reason: string,
): Promise<{ error?: string }> {
  try {
    if (!(await isAllowed(userId))) return NOT_MODERATOR;
    const ban = parseBan(length, reason, new Date());
    if ("error" in ban) return ban;
    const person = await getPerson(userId);
    if (!person) return { error: "They've deleted their account." };
    if (person.isModerator) return { error: "Moderators can't be banned." };
    if (await sharesModeratorLogin(userId)) {
      return {
        error:
          "A moderator now uses a login of this account, so they'd be banned too.",
      };
    }
    await saveBan(userId, ban);
    refresh();
    return {};
  } catch (error) {
    console.error("Could not save a ban", error);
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

export async function unbanPerson(userId: string): Promise<{ error?: string }> {
  try {
    if (!(await isAllowed(userId))) return NOT_MODERATOR;
    await deleteBan(userId);
    refresh();
    return {};
  } catch (error) {
    console.error("Could not lift a ban", error);
    return FAILED;
  }
}
