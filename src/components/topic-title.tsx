"use client";

import { useState, type FormEvent } from "react";
import { MAX_TITLE, MIN_TITLE } from "@/lib/forum";
import { editTitle } from "@/lib/forum-actions";
import { useForumAction } from "./use-forum-action";

type Props = { topicId: number; title: string; canEdit: boolean };

export function TopicTitle({ topicId, title, canEdit }: Props) {
  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState(title);
  const { error, isPending, run } = useForumAction();

  function submit(event: FormEvent) {
    event.preventDefault();
    run(
      () => editTitle(topicId, draft),
      () => setIsEditing(false),
    );
  }

  return (
    <>
      <h1
        className={`mt-2 font-display text-3xl leading-tight font-extrabold text-balance wrap-anywhere sm:text-4xl ${isEditing ? "sr-only" : ""}`}
      >
        {title}
      </h1>
      {canEdit && !isEditing && (
        <button
          onClick={() => {
            setDraft(title);
            setIsEditing(true);
          }}
          className="mt-2 text-sm text-muted underline hover:text-accent-ink"
        >
          Edit title
        </button>
      )}
      {isEditing && (
        <form onSubmit={submit} className="mt-3 max-w-2xl">
          <label className="block font-semibold">
            Title
            <input
              autoFocus
              required
              minLength={MIN_TITLE}
              maxLength={MAX_TITLE}
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              className="mt-2 block w-full rounded-md border border-line bg-panel px-3 py-2 font-normal"
            />
          </label>
          <div className="mt-3 flex items-center gap-4">
            <button
              disabled={isPending}
              className="rounded-md bg-accent px-4 py-2 font-semibold text-ink hover:bg-fg hover:text-page disabled:opacity-60"
            >
              Save title
            </button>
            <button
              type="button"
              onClick={() => setIsEditing(false)}
              className="py-2 underline hover:text-accent-ink"
            >
              Cancel
            </button>
          </div>
          <p role="alert" className="mt-2 text-sm empty:sr-only">
            {error}
          </p>
        </form>
      )}
    </>
  );
}
