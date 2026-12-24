"use client";

import { useState, useTransition } from "react";
import { useOnLeave } from "./use-on-leave";

type Props<D extends string> = {
  decide: (decision: D) => Promise<{ error?: string }>;
  choices: { decision: D; label: string }[];
};

/** What a moderator can do with a review, a post or a topic. */
export function DecisionButtons<D extends string>({
  decide,
  choices,
}: Props<D>) {
  const [error, setError] = useState("");
  useOnLeave(() => setError(""));
  const [isPending, startTransition] = useTransition();

  function run(decision: D) {
    startTransition(async () => {
      const result = await decide(decision).catch(() => ({
        error: "We couldn't reach Anistub. Check your connection.",
      }));
      setError(result.error ?? "");
    });
  }

  return (
    <div>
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
