"use client";

import { useState, useTransition, type ReactNode } from "react";
import { removeFromList, watchedNextEpisode } from "@/lib/list-actions";
import { ROW_STUB } from "./ticket";
import { useOfferUndo } from "./undo-tear";

const ACTIONS = { watched: watchedNextEpisode, remove: removeFromList };

type Props = {
  animeId: number;
  title: string;
  action: keyof typeof ACTIONS;
  label: string;
  children: ReactNode;
};

/** A row's stub that is torn off to run an action. */
export function StubButton({ animeId, title, action, label, children }: Props) {
  const offerUndo = useOfferUndo();
  const [error, setError] = useState("");
  const [isPending, startTransition] = useTransition();

  function run() {
    startTransition(async () => {
      const result = await ACTIONS[action](animeId).catch(() => ({
        error: "We couldn't reach Anibase. Check your connection.",
      }));
      if ("error" in result) {
        setError(result.error);
        return;
      }
      setError("");
      if (action === "watched" && result.entry) {
        const { progress, status } = result.entry;
        offerUndo({
          animeId,
          title,
          episode: progress,
          completed: status === "completed",
        });
      }
    });
  }

  return (
    <>
      <p
        role="alert"
        className={
          error
            ? "absolute inset-y-0 right-14 left-0 flex items-center rounded-l-lg bg-panel px-4 text-sm sm:right-20"
            : "sr-only"
        }
      >
        {error}
      </p>
      <button
        aria-label={label}
        disabled={isPending}
        onClick={run}
        className={`${ROW_STUB} relative origin-bottom-left cursor-pointer transition duration-300 hover:rotate-3 hover:bg-fg hover:text-page focus-visible:-outline-offset-6! focus-visible:outline-ink! disabled:translate-x-2 disabled:rotate-6 disabled:opacity-50`}
      >
        {children}
      </button>
    </>
  );
}
