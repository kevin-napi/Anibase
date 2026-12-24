"use client";

import { useState, useTransition, type FormEvent } from "react";
import { changeFriend } from "@/lib/friend-actions";
import { useOnLeave } from "./use-on-leave";

/** Adds someone by the username in their profile's address. */
export function AddFriendForm() {
  const [message, setMessage] = useState("");
  useOnLeave(() => setMessage(""));
  const [isPending, startTransition] = useTransition();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const username = String(new FormData(form).get("username"));
    startTransition(async () => {
      const { error } = await changeFriend("request", username).catch(() => ({
        error: "We couldn't reach Anistub. Check your connection.",
      }));
      setMessage(error ?? "Done. They're in your lists below.");
      if (!error) form.reset();
    });
  }

  return (
    <form onSubmit={submit}>
      <label className="block font-semibold" htmlFor="username">
        Add someone by username
      </label>
      <div className="mt-2 flex max-w-md gap-3">
        <input
          id="username"
          name="username"
          required
          maxLength={30}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          className="min-w-0 flex-1 rounded-md border border-line bg-panel px-3 py-2"
        />
        <button
          disabled={isPending}
          className="rounded-md bg-accent px-4 py-2 font-semibold text-ink hover:bg-fg hover:text-page disabled:opacity-60"
        >
          Add friend
        </button>
      </div>
      <p role="status" className="mt-2 empty:sr-only">
        {message}
      </p>
    </form>
  );
}
