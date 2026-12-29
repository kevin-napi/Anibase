"use client";

import { useState, useTransition, type FormEvent } from "react";
import { localDay } from "@/lib/finish-day";
import { setFinishedOn } from "@/lib/list-actions";
import { useOnLeave } from "./use-on-leave";

type Props = { mediaId: number; saved: string | null };

/** The day someone finished something, which only they know for older entries. */
export function FinishDate({ mediaId, saved }: Props) {
  const [day, setDay] = useState(saved ?? "");
  const [error, setError] = useState("");
  const [isPending, startTransition] = useTransition();
  useOnLeave(() => {
    setDay(saved ?? "");
    setError("");
  });

  function submit(event: FormEvent) {
    event.preventDefault();
    startTransition(async () => {
      const result = await setFinishedOn(mediaId, day || null).catch(() => ({
        error: "We couldn't reach Anistub. Check your connection.",
      }));
      setError(result.error ?? "");
    });
  }

  return (
    <form
      onSubmit={submit}
      className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-line pt-3 text-sm"
    >
      <label className="flex flex-wrap items-center gap-x-3 gap-y-1 text-muted">
        Finished on
        <input
          type="date"
          value={day}
          min="1917-01-01"
          max={localDay(new Date())}
          // The server's day can be another one than the visitor's.
          suppressHydrationWarning
          onChange={(event) => setDay(event.target.value)}
          className="h-9 rounded-md border border-line bg-page px-2 text-base text-fg"
        />
      </label>
      {day !== (saved ?? "") ? (
        <button
          disabled={isPending}
          className="h-9 rounded-md bg-accent px-3 font-semibold text-ink hover:bg-fg hover:text-page disabled:opacity-60"
        >
          Save date
        </button>
      ) : (
        !saved && <span className="text-muted">Not known yet</span>
      )}
      <p role="status" className="empty:hidden">
        {error}
      </p>
    </form>
  );
}
