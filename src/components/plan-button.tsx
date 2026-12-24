"use client";

import { useState, useTransition } from "react";
import { planToWatch } from "@/lib/list-actions";
import { PLAN_LOOK } from "./plan-look";
import { useOnLeave } from "./use-on-leave";

type Props = { mediaId: number; title: string; isPlanned: boolean };

/** Plans to watch an anime, or takes that back. */
export function PlanButton({ mediaId, title, isPlanned }: Props) {
  const [error, setError] = useState("");
  useOnLeave(() => setError(""));
  const [isPending, startTransition] = useTransition();

  function run() {
    startTransition(async () => {
      const result = await planToWatch(mediaId, !isPlanned).catch(() => ({
        error: "We couldn't reach Anistub. Check your connection.",
      }));
      setError("error" in result ? result.error : "");
    });
  }

  return (
    <>
      <span role="alert" className="text-sm font-semibold">
        {error}
      </span>
      <button
        onClick={run}
        disabled={isPending}
        aria-pressed={isPlanned}
        aria-label={`Plan to watch ${title}`}
        className={PLAN_LOOK}
      >
        {isPlanned ? "✓ On your list" : "+ Plan to watch"}
      </button>
    </>
  );
}
