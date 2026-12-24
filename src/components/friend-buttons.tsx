"use client";

import { useState, useTransition } from "react";
import { changeFriend } from "@/lib/friend-actions";
import type { FriendAction, Friendship } from "@/lib/friends";
import { useOnLeave } from "./use-on-leave";

const PRIMARY =
  "rounded-md bg-accent px-4 py-2 font-semibold text-ink hover:bg-fg hover:text-page disabled:opacity-60";
const PLAIN =
  "rounded-md border border-line px-4 py-2 font-semibold hover:border-accent hover:text-accent-ink disabled:opacity-60";

const CHOICES: Record<
  Friendship,
  { action: FriendAction; label: string; className: string }[]
> = {
  none: [{ action: "request", label: "Add friend", className: PRIMARY }],
  sent: [{ action: "remove", label: "Cancel request", className: PLAIN }],
  received: [
    { action: "accept", label: "Accept", className: PRIMARY },
    { action: "remove", label: "Decline", className: PLAIN },
  ],
  friends: [{ action: "remove", label: "Remove friend", className: PLAIN }],
  blocked: [{ action: "unblock", label: "Unblock", className: PLAIN }],
};

export function BlockButton({
  handle,
  name,
}: {
  handle: string;
  name: string;
}) {
  const [error, setError] = useState("");
  useOnLeave(() => setError(""));
  const [isPending, startTransition] = useTransition();

  function run() {
    const question = `Block ${name}? Their posts and reviews will be covered up for you, and you won't get requests or notifications from them. They aren't told, but they can't add you or write to you.`;
    if (!window.confirm(question)) return;
    startTransition(async () => {
      const result = await changeFriend("block", handle).catch(() => ({
        error: "We couldn't reach Anistub. Check your connection.",
      }));
      setError(result.error ?? "");
    });
  }

  return (
    <div>
      <button
        disabled={isPending}
        onClick={run}
        className="text-sm text-muted underline hover:text-accent-ink"
      >
        Block<span className="sr-only"> {name}</span>
      </button>
      <p role="alert" className="mt-2 text-sm empty:sr-only">
        {error}
      </p>
    </div>
  );
}

type Props = { handle: string; name: string; friendship: Friendship };

/** What someone can do about another person, given how they know each other. */
export function FriendButtons({ handle, name, friendship }: Props) {
  const [error, setError] = useState("");
  useOnLeave(() => setError(""));
  const [isPending, startTransition] = useTransition();

  function run(action: FriendAction) {
    if (
      friendship === "friends" &&
      !window.confirm(`Remove ${name} from your friends?`)
    ) {
      return;
    }
    startTransition(async () => {
      const result = await changeFriend(action, handle).catch(() => ({
        error: "We couldn't reach Anistub. Check your connection.",
      }));
      setError(result.error ?? "");
    });
  }

  return (
    <div>
      <div className="flex flex-wrap gap-3">
        {CHOICES[friendship].map(({ action, label, className }) => (
          <button
            key={label}
            disabled={isPending}
            onClick={() => run(action)}
            className={className}
          >
            {label}
            <span className="sr-only">: {name}</span>
          </button>
        ))}
      </div>
      <p role="alert" className="mt-2 text-sm empty:sr-only">
        {error}
      </p>
    </div>
  );
}
