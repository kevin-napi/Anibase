"use client";

import { useState, useTransition, type FormEvent } from "react";
import { lastDay } from "@/lib/finish-day";
import { setFinishedOn } from "@/lib/list-actions";
import { useOnLeave } from "./use-on-leave";

type Props = { mediaId: number; saved: string | null };

/** The day someone finished something, which only they know for older entries. */
export function FinishDate({ mediaId, saved }: Props) {
  const [day, setDay] = useState(saved ?? "");
  const [before, setBefore] = useState(saved);
  const [message, setMessage] = useState("");
  const [isPending, startTransition] = useTransition();
  useOnLeave(() => {
    setDay(saved ?? "");
    setMessage("");
  });
  // It also changes when they complete something again. What they typed since stays.
  if (before !== saved) {
    setBefore(saved);
    if (day === (before ?? "")) setDay(saved ?? "");
  }
  const isChanged = day !== (saved ?? "");

  function submit(event: FormEvent) {
    event.preventDefault();
    setMessage("");
    startTransition(async () => {
      const { error } = await setFinishedOn(mediaId, day || null).catch(() => ({
        error: "We couldn't reach Anistub. Check your connection.",
      }));
      setMessage(error ?? (day ? "Date saved." : "Date removed."));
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
          max={lastDay()}
          // The page can arrive just before midnight.
          suppressHydrationWarning
          onChange={(event) => {
            setDay(event.target.value);
            setMessage("");
          }}
          className="h-9 rounded-md border border-line bg-page px-2 text-base text-fg"
        />
      </label>
      {/* It stays after saving, so keyboards don't lose their place. */}
      <button
        aria-disabled={isPending || !isChanged}
        onClick={(event) => {
          if (isPending || !isChanged) event.preventDefault();
        }}
        className="h-9 rounded-md border border-line px-3 font-semibold hover:border-accent hover:text-accent-ink aria-disabled:cursor-default aria-disabled:opacity-60"
      >
        Save date
      </button>
      <p role="status">
        {message || (!saved && !isChanged && "Not known yet")}
      </p>
    </form>
  );
}
