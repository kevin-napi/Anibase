"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";

/**
 * Loads the page again when someone goes back to it, as Next.js keeps it the
 * way they left it. Only for pages where nobody writes anything.
 */
export function RefreshOnReturn() {
  const router = useRouter();
  const wasShown = useRef(false);
  useEffect(() => {
    if (wasShown.current) router.refresh();
    wasShown.current = true;
  }, [router]);
  return null;
}
