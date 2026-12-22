"use server";

import { refresh } from "next/cache";
import { getCurrentUser } from "./auth";
import { isMediaId } from "./list";
import { decide, DECISIONS, isModerator, type Decision } from "./report-data";

export async function decideOnReview(
  userId: string,
  mediaId: number,
  decision: Decision,
): Promise<{ error?: string }> {
  const user = await getCurrentUser();
  try {
    if (!user || !(await isModerator(user.id))) {
      return { error: "Only moderators can do that." };
    }
    if (
      typeof userId !== "string" ||
      !isMediaId(mediaId) ||
      !DECISIONS.includes(decision)
    ) {
      return { error: "That didn't work. Reload the page and try again." };
    }
    await decide(userId, mediaId, decision);
    refresh();
    return {};
  } catch (error) {
    console.error("Could not settle a report", error);
    return { error: "That didn't save. Please try again." };
  }
}
