"use client";

import { useState, useTransition } from "react";
import { removeFromList, watchedNextEpisode } from "@/lib/list-actions";

const ACTIONS = { watched: watchedNextEpisode, remove: removeFromList };

type Props = { animeId: number; action: keyof typeof ACTIONS; label: string };

export function ListRowButton({ animeId, action, label }: Props) {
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
    <div className="shrink-0 text-right">
      <button
        disabled={isPending}
        onClick={run}
        className="rounded-md border border-line px-3 py-2 text-sm font-semibold hover:border-accent hover:text-accent disabled:opacity-60"
      >
        {label}
      </button>
      {error && (
        <p role="alert" className="mt-1 max-w-40 text-sm">
          {error}
        </p>
      )}
    </div>
  );
}
