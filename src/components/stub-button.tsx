"use client";

import { useState, useTransition } from "react";
import { removeFromList, watchedNextEpisode } from "@/lib/list-actions";
import type { Stub } from "@/lib/ticket";
import { STUB, StubLines } from "./ticket";

const ACTIONS = { watched: watchedNextEpisode, remove: removeFromList };

type Props = {
  animeId: number;
  action: keyof typeof ACTIONS;
  label: string;
  stub: Stub;
};

/** A ticket stub that is torn off to run an action. */
export function StubButton({ animeId, action, label, stub }: Props) {
  const [error, setError] = useState("");
  const [isPending, startTransition] = useTransition();

  function run() {
    startTransition(async () => {
      const result = await ACTIONS[action](animeId).catch(() => ({
        error: "We couldn't reach Anibase. Check your connection.",
      }));
      setError(("error" in result && result.error) || "");
    });
  }

  return (
    <>
      <button
        aria-label={label}
        disabled={isPending}
        onClick={run}
        className={`${STUB} relative origin-top-left cursor-pointer transition duration-300 hover:rotate-1 hover:bg-paper focus-visible:-outline-offset-6! focus-visible:outline-ink! disabled:translate-y-2 disabled:rotate-2 disabled:opacity-50 sm:origin-bottom-left sm:hover:rotate-3 sm:disabled:translate-x-3 sm:disabled:translate-y-0 sm:disabled:rotate-6`}
      >
        {error ? (
          <span className="text-xs font-semibold">{error}</span>
        ) : (
          <StubLines stub={stub} />
        )}
      </button>
      <p role="alert" className="sr-only">
        {error}
      </p>
    </>
  );
}
