"use client";

import Link from "next/link";
import { useRef, useState, useTransition, type FormEvent } from "react";
import { NO_PROFILE } from "@/lib/forum";
import { allowUploader, stopUploader } from "@/lib/staff-actions";
import type { Uploader } from "@/lib/staff-data";
import { useOnLeave } from "./use-on-leave";

/** Lets an owner choose who can upload pictures. */
export function UploaderList({ uploaders }: { uploaders: Uploader[] }) {
  const [message, setMessage] = useState("");
  useOnLeave(() => setMessage(""));
  const [isPending, startTransition] = useTransition();
  const messageRef = useRef<HTMLParagraphElement>(null);

  function run(
    action: () => Promise<{ error?: string }>,
    done: string,
    onDone?: () => void,
  ) {
    if (isPending) return;
    setMessage("");
    startTransition(async () => {
      const { error } = await action().catch(() => ({
        error: "We couldn't reach Anistub. Check your connection.",
      }));
      setMessage(error ?? done);
      if (!error) onDone?.();
    });
  }

  function allow(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const username = String(new FormData(form).get("username"))
      .trim()
      .replace(/^@/, "");
    run(
      () => allowUploader(username),
      `Done. @${username} can upload pictures now.`,
      () => form.reset(),
    );
  }

  return (
    <section>
      <h2 className="mt-12 font-display text-2xl font-bold">
        Who can upload pictures
      </h2>
      <p className="mt-2 max-w-prose">
        They can use a picture of their own as their profile picture, and add
        pictures to characters. Owners always can, and all staff can add to
        characters. If you stop someone, the pictures they have stay.
      </p>
      <form onSubmit={allow} className="mt-4 flex flex-wrap items-end gap-3">
        <label className="min-w-0 flex-1 basis-52 font-semibold">
          Username
          <input
            name="username"
            required
            maxLength={30}
            placeholder="@"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            className="mt-2 block h-11 w-full rounded-md border border-line bg-panel px-3 font-normal placeholder:text-muted"
          />
        </label>
        <button
          aria-disabled={isPending}
          className="h-11 rounded-md bg-accent px-4 font-semibold text-ink hover:bg-fg hover:text-page aria-disabled:opacity-60"
        >
          Allow
        </button>
      </form>
      <p
        ref={messageRef}
        tabIndex={-1}
        role="status"
        className="mt-3 wrap-anywhere empty:sr-only"
      >
        {message}
      </p>
      {uploaders.length > 0 ? (
        <ul className="mt-4 divide-y divide-line border-y border-line">
          {uploaders.map(({ userId, handle, name }) => (
            <li
              key={userId}
              className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 py-4"
            >
              <div className="min-w-0 flex-1 basis-56">
                {handle ? (
                  <Link
                    href={`/u/${handle}`}
                    className="font-semibold wrap-anywhere hover:text-accent-ink"
                  >
                    {name}
                  </Link>
                ) : (
                  <p className="font-semibold">{NO_PROFILE}</p>
                )}
                <p className="mt-1 text-muted wrap-anywhere">
                  {handle ? `@${handle}` : `Account ${userId}`}
                </p>
              </div>
              <button
                aria-disabled={isPending}
                onClick={() =>
                  run(
                    () => stopUploader(userId),
                    `Done. ${name ?? "This person"} can't upload pictures any more.`,
                    // The button that was pressed is about to go.
                    () => messageRef.current?.focus(),
                  )
                }
                className="rounded-md border border-line px-4 py-2 font-semibold hover:border-accent hover:text-accent-ink aria-disabled:opacity-60"
              >
                Stop<span className="sr-only">: {name ?? NO_PROFILE}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-4 text-muted">Only owners so far.</p>
      )}
    </section>
  );
}
