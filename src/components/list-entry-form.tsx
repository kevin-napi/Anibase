"use client";

import { useEffect, useState, useTransition, type FormEvent } from "react";
import { localDay } from "@/lib/finish-day";
import {
  LIST_STATUSES,
  MAX_SCORE,
  NEW_ENTRY,
  STATUS_LABELS,
  UNITS,
  isSameEntry,
  mergeEntry,
  type ListEntry,
  type ListStatus,
} from "@/lib/list";
import {
  removeFromList,
  saveToList,
  type ListResult,
} from "@/lib/list-actions";
import type { MediaKind } from "@/lib/types";

type Props = {
  kind: MediaKind;
  mediaId: number;
  /** Its episodes or chapters. */
  length: number | null;
  saved: ListEntry | null;
  /** It isn't out yet, so all anyone can do is plan it. */
  unreleased: boolean;
};

const NOTHING = { text: "", isError: false };
const FIELD =
  "mt-1 block h-11 w-full rounded-md border border-line bg-page px-3 text-base text-fg";
const BUTTON =
  "rounded-md bg-accent h-11 px-4 font-semibold text-ink hover:bg-fg hover:text-page disabled:opacity-60";

export function ListEntryForm({
  kind,
  mediaId,
  length,
  saved,
  unreleased,
}: Props) {
  const { unit, done } = UNITS[kind];
  const [entry, setEntry] = useState(saved ?? NEW_ENTRY);
  const [before, setBefore] = useState(entry);
  const [message, setMessage] = useState(NOTHING);
  const [isPending, startTransition] = useTransition();

  // Next.js can show an older copy of this page first, and saving that would
  // undo what was changed on My list.
  const now = saved ?? NEW_ENTRY;
  if (!isSameEntry(before, now)) {
    setBefore(now);
    setEntry(mergeEntry(before, entry, now));
  }

  // The page stays around, hidden, while people visit others. What it said may
  // not be true any more when they come back.
  useEffect(() => () => setMessage(NOTHING), []);

  function change(values: Partial<ListEntry>) {
    setEntry({ ...entry, ...values });
    setMessage(NOTHING);
  }

  function changeStatus(status: ListStatus) {
    const finished = status === "completed" && length;
    change({ status, ...(finished && { progress: length }) });
  }

  function run(action: () => Promise<ListResult>, success: string) {
    startTransition(async () => {
      const result = await action().catch(() => ({
        error: "We couldn't reach Anistub. Check your connection.",
      }));
      if ("error" in result) {
        setMessage({ text: result.error, isError: true });
      } else {
        // Keeps what was changed while this was saving.
        setEntry((form) => mergeEntry(entry, form, result.entry ?? NEW_ENTRY));
        setMessage({ text: success, isError: false });
      }
    });
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    run(
      () => saveToList(kind, mediaId, entry, localDay(new Date())),
      "Saved to your list.",
    );
  }

  const footer = (
    <div className="flex flex-wrap items-center gap-x-4">
      {saved && (
        <button
          type="button"
          disabled={isPending}
          onClick={() =>
            run(() => removeFromList(mediaId), "Removed from your list.")
          }
          className="pt-3 text-sm underline hover:text-accent-ink disabled:opacity-60"
        >
          Remove from list
        </button>
      )}
      <p role="status" className="text-sm not-empty:pt-3">
        {/* Not next to changes that aren't saved yet. */}
        {(message.isError || isSameEntry(entry, now)) && message.text}
      </p>
    </div>
  );

  if (unreleased) {
    const planned = STATUS_LABELS[kind].planning;
    // Older entries can have more in them, from before this was checked.
    const isPlanned =
      saved?.status === "planning" && !saved.score && !saved.progress;
    return (
      <div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p>
            {isPlanned
              ? `On your list: ${planned}. It isn't out yet.`
              : "This isn't out yet. You can rate it once it is."}
          </p>
          {!isPlanned && (
            <button
              type="button"
              disabled={isPending}
              onClick={() =>
                run(
                  () => saveToList(kind, mediaId, NEW_ENTRY),
                  "Saved to your list.",
                )
              }
              className={BUTTON}
            >
              {planned}
            </button>
          )}
        </div>
        {footer}
      </div>
    );
  }

  return (
    <form onSubmit={submit}>
      <div className="grid grid-cols-2 items-end gap-3 lg:grid-cols-[1fr_1fr_1fr_auto]">
        <label className="text-sm text-muted">
          Status
          <select
            value={entry.status}
            onChange={(e) => changeStatus(e.target.value as ListStatus)}
            className={FIELD}
          >
            {LIST_STATUSES.map((status) => (
              <option key={status} value={status}>
                {STATUS_LABELS[kind][status]}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm text-muted">
          Your rating
          <select
            value={entry.score ?? ""}
            onChange={(e) => change({ score: Number(e.target.value) || null })}
            className={FIELD}
          >
            <option value="">Not rated</option>
            {Array.from({ length: MAX_SCORE }, (_, i) => MAX_SCORE - i).map(
              (score) => (
                <option key={score}>{score}</option>
              ),
            )}
          </select>
        </label>
        <label className="text-sm text-muted">
          <span className="capitalize">{unit}s</span> {done}
          {length ? ` (of ${length})` : ""}
          <input
            type="number"
            inputMode="numeric"
            min={0}
            max={length ?? undefined}
            value={entry.progress}
            onChange={(e) => change({ progress: e.target.valueAsNumber || 0 })}
            className={FIELD}
          />
        </label>
        <button disabled={isPending} className={BUTTON}>
          {saved ? "Save changes" : "Add to my list"}
        </button>
      </div>
      {footer}
    </form>
  );
}
