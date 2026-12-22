"use server";

import { refresh } from "next/cache";
import { getCurrentUser } from "./auth";
import { areRowIds, POSTS_PER_PAGE } from "./forum";
import { markRead } from "./notification-data";

/** Called once someone has the replies in front of them. */
export async function markSeen(postIds: number[]) {
  const user = await getCurrentUser();
  if (!user || !areRowIds(postIds, POSTS_PER_PAGE)) return;
  await markRead(user.id, postIds);
  refresh();
}

export async function markAllRead() {
  const user = await getCurrentUser();
  if (!user) return;
  await markRead(user.id);
  refresh();
}
