"use client";

import { startTransition, useEffect, useRef } from "react";
import { markSeen } from "@/lib/notification-actions";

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
