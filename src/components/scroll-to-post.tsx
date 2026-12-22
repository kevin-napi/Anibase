"use client";

import { useEffect, useRef } from "react";

/**
 * Goes to the post in the address. The browser and Next.js both look for it
 * before the posts have streamed in, so they never find it.
 */
export function ScrollToPost({ postIds }: { postIds: number[] }) {
  const done = useRef("");
  const ids = postIds.join();
  useEffect(() => {
    const { hash } = window.location;
    // Once each, so new replies coming in don't move the page.
    if (hash === done.current) return;
    const target = ids.split(",").find((id) => hash === `#post-${id}`);
    if (!target) return;
    done.current = hash;
    document.getElementById(`post-${target}`)?.scrollIntoView();
  }, [ids]);
  return null;
}
