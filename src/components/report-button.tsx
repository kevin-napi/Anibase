"use client";

import Link from "next/link";
import { useState, useTransition, type FormEvent } from "react";
import { REASON_LABELS, REPORT_REASONS, type ReportReason } from "@/lib/review";
import { useOnLeave } from "./use-on-leave";

const QUIET = "text-sm text-muted underline hover:text-accent-ink";

type Props = {
  /** What's being reported: "review", "post" or "message". */
  what: string;
  send: (reason: ReportReason) => Promise<{ error?: string }>;
  /** Set for people who have to sign in first. */
  signInHref: string | null;
  className?: string;
};

export function ReportButton({
  what,
  send,
  signInHref,
  className = "mt-4",
}: Props) {
  const [step, setStep] = useState<"closed" | "open" | "sent">("closed");
  const [error, setError] = useState("");
  useOnLeave(() => setError(""));
  const [isPending, startTransition] = useTransition();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const reason = new FormData(event.currentTarget).get("reason");
    startTransition(async () => {
      const result = await send(reason as ReportReason).catch(() => ({
        error: "We couldn't reach Anistub. Check your connection.",
      }));
      setError(result.error ?? "");
      if (!result.error) setStep("sent");
    });
  }

  return (
    <div className={className}>
      {signInHref && (
        <Link href={signInHref} className={QUIET}>
          Report
        </Link>
      )}
      {!signInHref && step === "closed" && (
        <button onClick={() => setStep("open")} className={QUIET}>
          Report
        </button>
      )}
      {step === "open" && (
        <form onSubmit={submit}>
          <fieldset>
            <legend className="font-semibold">
              What&apos;s wrong with this {what}?
            </legend>
            <div className="mt-2 grid gap-2">
              {REPORT_REASONS.map((reason) => (
                <label key={reason} className="flex items-center gap-3">
                  <input
                    type="radio"
                    name="reason"
                    value={reason}
                    required
                    className="size-5 accent-accent"
                  />
                  {REASON_LABELS[reason]}
                </label>
              ))}
            </div>
          </fieldset>
          <div className="mt-4 flex items-center gap-4">
            <button
              disabled={isPending}
              className="rounded-md bg-accent px-4 py-2 font-semibold text-ink hover:bg-fg hover:text-page disabled:opacity-60"
            >
              Send report
            </button>
            <button
              type="button"
              onClick={() => {
                setStep("closed");
                setError("");
              }}
              className="py-2 underline hover:text-accent-ink"
            >
              Cancel
            </button>
          </div>
        </form>
      )}
      <p role="status" className="mt-2 text-sm empty:sr-only">
        {error || (step === "sent" && "Thanks. A moderator will take a look.")}
      </p>
    </div>
  );
}
