"use client";

import { startTransition, useEffect, useRef } from "react";
import {
  markFriendsSeen,
  markMediaSeen,
  markSeen,
} from "@/lib/notification-actions";

/**
 * Clears the notifications for the posts on this page. Done from the browser,
 * so a page that's only loaded ahead of a click doesn't count as read.
 */
export function MarkSeen({ postIds }: { postIds: number[] }) {
  const sent = useRef("");
  useEffect(() => {
    const ids = postIds.join();
    if (sent.current === ids) return;
    sent.current = ids;
    startTransition(async () => {
      // If this fails, they just stay unread until the next visit.
      await markSeen(postIds).catch(() => {});
    });
  }, [postIds]);
  return null;
}

/** The same for what's new about the anime on this page. */
export function MarkMediaSeen({ mediaId }: { mediaId: number }) {
  useEffect(() => {
    startTransition(async () => {
      await markMediaSeen(mediaId).catch(() => {});
    });
  }, [mediaId]);
  return null;
}

/** The same for friend requests, new and accepted ones. */
export function MarkFriendsSeen() {
  useEffect(() => {
    startTransition(async () => {
      await markFriendsSeen().catch(() => {});
    });
  }, []);
  return null;
}
