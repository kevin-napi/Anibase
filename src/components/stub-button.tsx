"use client";

import { useState, useTransition, type ReactNode } from "react";
import { localDay } from "@/lib/finish-day";
import { finishNext, removeFromList } from "@/lib/list-actions";
import type { MediaKind } from "@/lib/types";
import { ROW_STUB } from "./ticket";
import { useOfferUndo } from "./undo-tear";

const ACTIONS = {
  next: (kind: MediaKind, mediaId: number, from?: number) =>
    finishNext(kind, mediaId, localDay(new Date()), from),
  remove: (_kind: MediaKind, mediaId: number) => removeFromList(mediaId),
};

type Props = {
  kind: MediaKind;
  mediaId: number;
  title: string;
  action: keyof typeof ACTIONS;
  label: string;
  /** The progress it shows, for "next" to leave alone any other. */
  from?: number;
  children: ReactNode;
};

/** A row's stub that is torn off to run an action. */
export function StubButton({
  kind,
  mediaId,
  title,
  action,
  label,
  from,
  children,
}: Props) {
  const offerUndo = useOfferUndo();
  const [error, setError] = useState("");
  const [isPending, startTransition] = useTransition();

  function run() {
    if (isPending) return;
    startTransition(async () => {
      const result = await ACTIONS[action](kind, mediaId, from).catch(() => ({
        error: "We couldn't reach Anistub. Check your connection.",
      }));
      if ("error" in result) {
        setError(result.error);
        return;
      }
      setError("");
      if (action === "next" && result.entry) {
        const { progress, status } = result.entry;
        offerUndo({
          kind,
          mediaId,
          title,
          progress,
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
        // Not disabled, as that takes the focus away.
        aria-disabled={isPending}
        onClick={run}
        className={`${ROW_STUB} relative origin-bottom-left cursor-pointer transition duration-300 hover:rotate-3 hover:bg-fg hover:text-page focus-visible:-outline-offset-6! focus-visible:outline-ink! aria-disabled:translate-x-2 aria-disabled:rotate-6 aria-disabled:opacity-50`}
      >
        {children}
      </button>
    </>
  );
}
