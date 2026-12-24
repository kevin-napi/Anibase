"use client";

import { useEffect, useState, useTransition, type FormEvent } from "react";
import { MAX_REVIEW, MIN_REVIEW, type ReviewInput } from "@/lib/review";
import {
  postReview,
  removeReview,
  type ReviewResult,
} from "@/lib/review-actions";
import type { MediaKind } from "@/lib/types";

const PRIMARY =
  "rounded-md bg-accent px-4 py-2 font-semibold text-ink hover:bg-fg hover:text-page disabled:opacity-60";

type Props = {
  kind: MediaKind;
  mediaId: number;
  saved: ReviewInput | null;
  /** For someone who's banned. */
  canOnlyDelete?: boolean;
};

const EMPTY: ReviewInput = { body: "", hasSpoilers: false };

export function ReviewForm({
  kind,
  mediaId,
  saved,
  canOnlyDelete = false,
}: Props) {
  const start = saved ?? EMPTY;
  const [isOpen, setIsOpen] = useState(false);
  const [body, setBody] = useState(start.body);
  const [hasSpoilers, setHasSpoilers] = useState(start.hasSpoilers);
  const [message, setMessage] = useState("");
  const [isPending, startTransition] = useTransition();

  // A moderator may mark it as spoilers, or its writer change it in another
  // tab. That must show here, or saving would undo it.
  const [seen, setSeen] = useState(start);
  if (seen.body !== start.body || seen.hasSpoilers !== start.hasSpoilers) {
    setSeen(start);
    if (body === seen.body) setBody(start.body);
    if (hasSpoilers === seen.hasSpoilers) setHasSpoilers(start.hasSpoilers);
  }

  // Next.js keeps the page around after leaving it.
  useEffect(() => () => setMessage(""), []);

  function run(action: () => Promise<ReviewResult>, onDone: () => void) {
    startTransition(async () => {
      const { error } = await action().catch(() => ({
        error: "We couldn't reach Anistub. Check your connection.",
      }));
      if (error) {
        setMessage(error);
        return;
      }
      setIsOpen(false);
      onDone();
    });
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    run(
      () => postReview(kind, mediaId, { body, hasSpoilers }),
      () => setMessage("Your review is up."),
    );
  }

  function remove() {
    if (!window.confirm("Delete your review? This can't be undone.")) return;
    run(
      () => removeReview(mediaId),
      () => setMessage("Your review is deleted."),
    );
  }

  return (
    <div className="mb-6">
      {isOpen ? (
        <form
          onSubmit={submit}
          className="rounded-lg bg-panel p-5 shadow-[0_3px_0_var(--color-line)]"
        >
          <label className="block font-semibold">
            Your review
            <textarea
              autoFocus
              required
              rows={8}
              minLength={MIN_REVIEW}
              maxLength={MAX_REVIEW}
              value={body}
              readOnly={isPending}
              onChange={(event) => setBody(event.target.value)}
              className="mt-2 block w-full rounded-md border border-line bg-page px-3 py-2 font-normal"
            />
          </label>
          <p className="mt-1 text-sm text-muted">
            {body.length} of {MAX_REVIEW} characters. At least {MIN_REVIEW}.
          </p>
          <label className="mt-4 flex items-center gap-3">
            <input
              type="checkbox"
              checked={hasSpoilers}
              disabled={isPending}
              onChange={(event) => setHasSpoilers(event.target.checked)}
              className="size-5 accent-accent"
            />
            It has spoilers
          </label>
          <p className="mt-4 text-sm text-muted">
            Anyone can read it, next to your profile and your rating and
            progress from your list.
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
            <button disabled={isPending} className={PRIMARY}>
              {saved ? "Save review" : "Post review"}
            </button>
            <button
              type="button"
              disabled={isPending}
              onClick={() => {
                setIsOpen(false);
                setMessage("");
              }}
              className="py-2 underline hover:text-accent-ink"
            >
              Cancel
            </button>
            {saved && (
              <button
                type="button"
                disabled={isPending}
                onClick={remove}
                className="py-2 underline hover:text-accent-ink"
              >
                Delete review
              </button>
            )}
          </div>
        </form>
      ) : canOnlyDelete ? (
        <button disabled={isPending} onClick={remove} className={PRIMARY}>
          Delete your review
        </button>
      ) : (
        <button
          onClick={() => {
            setBody(start.body);
            setHasSpoilers(start.hasSpoilers);
            setIsOpen(true);
            setMessage("");
          }}
          className={PRIMARY}
        >
          {saved ? "Edit your review" : "Write a review"}
        </button>
      )}
      <p role="status" className={message ? "mt-3" : "sr-only"}>
        {message}
      </p>
    </div>
  );
}
