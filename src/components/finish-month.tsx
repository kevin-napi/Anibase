"use client";

import { useState, useTransition } from "react";
import { setFinishedOn } from "@/lib/list-actions";
import { MONTHS } from "@/lib/recap";
import { useOnLeave } from "./use-on-leave";

type Props = {
  mediaId: number;
  title: string;
  year: number;
  /** How many months of the year there are so far. */
  months: number;
  /** A day in that year. */
  saved: string | null;
};

const NOTHING = { text: "", isError: false };

/** Picks the month an anime was finished in, and saves right away. */
export function FinishMonth({ mediaId, title, year, months, saved }: Props) {
  const savedMonth = saved ? saved.slice(5, 7) : "";
  // What was picked here, as the page only follows a moment later.
  const [picked, setPicked] = useState<string | null>(null);
  const [message, setMessage] = useState(NOTHING);
  const [isPending, startTransition] = useTransition();
  useOnLeave(() => {
    setPicked(null);
    setMessage(NOTHING);
  });

  function save(month: string) {
    setPicked(month);
    setMessage(NOTHING);
    startTransition(async () => {
      const { error } = await setFinishedOn(
        mediaId,
        month ? `${year}-${month}-01` : null,
      ).catch(() => ({
        error: "We couldn't reach Anistub. Check your connection.",
      }));
      // Unless another month was picked meanwhile.
      if (error) setPicked((now) => (now === month ? null : now));
      setMessage({ text: error ?? "Saved", isError: Boolean(error) });
    });
  }

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <p
        role="status"
        className={`text-sm empty:hidden ${message.isError ? "" : "text-muted"}`}
      >
        {message.text}
      </p>
      <select
        aria-label={`When you finished ${title}`}
        value={picked ?? savedMonth}
        aria-busy={isPending}
        onChange={(event) => save(event.target.value)}
        className={`h-10 w-40 rounded-md border px-2 text-base ${(picked ?? savedMonth) ? "border-accent bg-accent font-semibold text-ink" : "border-line bg-page text-fg"}`}
      >
        <option value="">Not in {year}</option>
        {MONTHS.slice(0, months).map((name, index) => (
          <option key={name} value={String(index + 1).padStart(2, "0")}>
            {name}
          </option>
        ))}
      </select>
    </div>
  );
}
