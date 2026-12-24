"use client";

import { useEffect, useState } from "react";

const KEY = "account";

/** When signing out: nobody uses this browser now. */
export function forgetAccount() {
  try {
    localStorage.removeItem(KEY);
  } catch {}
}

/**
 * Loads the page again when someone signed in to another account in another
 * tab. Otherwise this one would still show the first account, and save what's
 * on it to the second.
 */
export function SameAccount({ userId }: { userId: string }) {
  const [shown] = useState(userId);
  useEffect(() => {
    // This page is from before, even if the header already isn't.
    if (userId !== shown) return window.location.reload();
    // Browsers can be set to refuse storage.
    const read = () => {
      try {
        return localStorage.getItem(KEY);
      } catch {
        return null;
      }
    };
    const check = () => {
      const latest = read();
      if (latest && latest !== shown) window.location.reload();
    };
    try {
      localStorage.setItem(KEY, shown);
    } catch {
      return; // What's in there is older than this page.
    }
    // Phones and the back button bring back pages that slept through it.
    const events = ["storage", "focus", "pageshow"];
    for (const event of events) window.addEventListener(event, check);
    return () => {
      for (const event of events) window.removeEventListener(event, check);
    };
  }, [userId, shown]);
  return null;
}
