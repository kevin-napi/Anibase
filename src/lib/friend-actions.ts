"use server";

import { refresh } from "next/cache";
import { getCurrentUser } from "./auth";
import { banMessage } from "./ban";
import { getBan } from "./ban-data";
import {
  acceptFriend,
  blockPerson,
  FriendError,
  removeFriend,
  requestFriend,
  unblockPerson,
} from "./friend-data";
import { isFriendAction, type FriendAction } from "./friends";
import { parseHandle } from "./profile";
import { getOwnProfile, getProfileByHandle } from "./profile-data";

export type FriendResult = { error?: string };

const ACTIONS: Record<
  FriendAction,
  (userId: string, otherId: string) => Promise<boolean | void>
> = {
  request: requestFriend,
  accept: acceptFriend,
  remove: removeFriend,
  block: blockPerson,
  unblock: unblockPerson,
};

/** Works out whose username it is, then runs the action on both people. */
export async function changeFriend(
  action: FriendAction,
  username: string,
): Promise<FriendResult> {
  const user = await getCurrentUser();
  if (!user) return { error: "You've been signed out. Sign in and try again." };
  if (!isFriendAction(action)) {
    return { error: "That didn't work. Reload the page and try again." };
  }
  // People often type the @ that profiles show.
  const handle = parseHandle(String(username).trim().replace(/^@/, ""));
  try {
    const other = handle && (await getProfileByHandle(handle));
    if (!other) return { error: "Nobody has that username." };
    if (other.userId === user.id) return { error: "That's you!" };
    if (action === "request" || action === "accept") {
      const [ban, profile] = await Promise.all([
        getBan(user.id),
        getOwnProfile(user.id),
      ]);
      if (ban) return { error: banMessage(ban) };
      // Without one, the other person couldn't see who is asking.
      if (!profile) return { error: "Create your public profile first." };
    }
    if ((await ACTIONS[action](user.id, other.userId)) === false) {
      return { error: "You can't add this person." };
    }
    refresh();
    return {};
  } catch (error) {
    if (error instanceof FriendError) return { error: error.message };
    console.error("Could not change a friendship", error);
    return { error: "That didn't save. Please try again." };
  }
}

/** Works for people who took their profile down too. */
export async function unblock(userId: string): Promise<FriendResult> {
  const user = await getCurrentUser();
  if (!user) return { error: "You've been signed out. Sign in and try again." };
  if (typeof userId !== "string") {
    return { error: "That didn't work. Reload the page and try again." };
  }
  try {
    await unblockPerson(user.id, userId);
    refresh();
    return {};
  } catch (error) {
    console.error("Could not unblock someone", error);
    return { error: "That didn't save. Please try again." };
  }
}
