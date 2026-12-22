"use client";

import { useState, useTransition } from "react";
import { decideOnReview } from "@/lib/report-actions";
import type { Decision } from "@/lib/report-data";

type Props = {
  userId: string;
  mediaId: number;
  choices: { decision: Decision; label: string }[];
};

/** What a moderator can do with a review. */
export function DecisionButtons({ userId, mediaId, choices }: Props) {
  const [error, setError] = useState("");
  const [isPending, startTransition] = useTransition();

  function run(decision: Decision) {
    startTransition(async () => {
      const result = await decideOnReview(userId, mediaId, decision).catch(
        () => ({ error: "We couldn't reach Anibase. Check your connection." }),
      );
      setError(result.error ?? "");
    });
  }

  return (
    <div className="mt-5">
      <div className="flex flex-wrap gap-3">
        {choices.map(({ decision, label }) => (
          <button
            key={decision}
            disabled={isPending}
            onClick={() => run(decision)}
            className="rounded-md border border-line px-4 py-2 font-semibold hover:border-accent hover:text-accent-ink disabled:opacity-60"
          >
            {label}
          </button>
        ))}
      </div>
      <p role="alert" className="mt-2 empty:sr-only">
        {error}
      </p>
    </div>
  );
}
