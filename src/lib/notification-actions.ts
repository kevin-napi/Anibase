"use server";

import { refresh } from "next/cache";
import { getCurrentUser } from "./auth";
import { areRowIds, POSTS_PER_PAGE } from "./forum";
import { isMediaId } from "./list";
import * as data from "./notification-data";
import { isSwitchName, type SwitchName } from "./notifications";

/** Called once someone has the replies in front of them. */
export async function markSeen(postIds: number[]) {
  const user = await getCurrentUser();
  if (!user || !areRowIds(postIds, POSTS_PER_PAGE)) return;
  await data.markRead(user.id, postIds);
  refresh();
}

/** Called once someone has an anime's page in front of them. */
export async function markMediaSeen(mediaId: number) {
  const user = await getCurrentUser();
  if (!user || !isMediaId(mediaId)) return;
  await data.markAiringsRead(user.id, mediaId);
  refresh();
}

/** Called once someone has the friends page in front of them. */
export async function markFriendsSeen() {
  const user = await getCurrentUser();
  if (!user) return;
  await data.markFriendsRead(user.id);
  refresh();
}

export async function markAllRead() {
  const user = await getCurrentUser();
  if (!user) return;
  await data.markAllRead(user.id);
  refresh();
}

/** Turns one kind of notification on or off. Returns what went wrong. */
export async function changeSwitch(
  name: SwitchName,
  isOn: boolean,
): Promise<{ error?: string }> {
  const user = await getCurrentUser();
  if (!user) {
    return { error: "You've been signed out. Sign in and try again." };
  }
  const failed = { error: "That didn't save. Please try again." };
  if (!isSwitchName(name) || typeof isOn !== "boolean") return failed;
  try {
    await data.saveSwitch(user.id, name, isOn);
    refresh();
    return {};
  } catch (error) {
    console.error("Could not save a notification switch", error);
    return failed;
  }
}
