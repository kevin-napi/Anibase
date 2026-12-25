"use client";

import { useState, useTransition, type FormEvent } from "react";
import {
  BAN_LENGTHS,
  MAX_BAN_REASON,
  MUTE_LENGTHS,
  type BanLength,
} from "@/lib/ban";
import { useOnLeave } from "./use-on-leave";

type Props = {
  ban: (length: BanLength, reason: string) => Promise<{ error?: string }>;
  /** Whether there's one already. */
  isBanned: boolean;
  /** For staff, who are muted instead. */
  isMute?: boolean;
};

export function BanForm({ ban, isBanned, isMute = false }: Props) {
  const [error, setError] = useState("");
  useOnLeave(() => setError(""));
  const [isPending, startTransition] = useTransition();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const length = form.get("length") as BanLength;
    const reason = String(form.get("reason"));
    startTransition(async () => {
      const result = await ban(length, reason).catch(() => ({
        error: "We couldn't reach Anistub. Check your connection.",
      }));
      setError(result.error ?? "");
    });
  }

  return (
    <form
      onSubmit={submit}
      className="rounded-lg bg-panel p-5 shadow-[0_3px_0_var(--color-line)] sm:p-6"
    >
      <fieldset>
        <legend className="font-semibold">How long</legend>
        <div className="mt-3 flex flex-wrap gap-x-6 gap-y-3">
          {Object.entries(isMute ? MUTE_LENGTHS : BAN_LENGTHS).map(
            ([key, { label }]) => (
              <label key={key} className="flex items-center gap-2">
                <input
                  type="radio"
                  name="length"
                  value={key}
                  required
                  className="size-5 accent-accent"
                />
                {label}
              </label>
            ),
          )}
        </div>
      </fieldset>
      <label className="mt-6 block font-semibold">
        Reason, which they&apos;ll see
        <textarea
          name="reason"
          required
          rows={3}
          maxLength={MAX_BAN_REASON}
          className="mt-2 block w-full rounded-md border border-line bg-page px-3 py-2 font-normal"
        />
      </label>
      <button
        disabled={isPending}
        className="mt-5 rounded-md bg-red-700 px-4 py-2 font-semibold text-white hover:bg-red-600 disabled:opacity-60"
      >
        {isBanned
          ? `Replace the ${isMute ? "mute" : "ban"}`
          : `${isMute ? "Mute" : "Ban"} them`}
      </button>
      <p role="alert" className="mt-3 empty:sr-only">
        {error}
      </p>
    </form>
  );
}
