"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import type { ForumResult } from "@/lib/forum-actions";
import { useOnLeave } from "./use-on-leave";

/** Runs a forum action, keeps its error and goes where it leads. */
export function useForumAction() {
  const router = useRouter();
  const [error, setError] = useState("");
  useOnLeave(() => setError(""));
  const [isPending, startTransition] = useTransition();

  function run(action: () => Promise<ForumResult>, onDone?: () => void) {
    startTransition(async () => {
      const result = await action().catch(
        (): ForumResult => ({
          error: "We couldn't reach Anistub. Check your connection.",
        }),
      );
      setError(result.error ?? "");
      if (result.error) return;
      onDone?.();
      if (result.href) router.push(result.href);
    });
  }

  return { error, isPending, run };
}
