"use client";

import Link from "next/link";
import { useEffect, useState, useTransition } from "react";
import { changeFavorite, type FavoriteResult } from "@/lib/profile-actions";

type Props = {
  kind: "characters" | "voices";
  id: number;
  name: string;
  isFavorite: boolean;
  handle: string;
};

export const FAVORITE_LOOK =
  "inline-flex cursor-pointer items-center gap-2 rounded-md border border-line px-4 py-2 font-semibold hover:border-accent hover:text-accent-ink disabled:opacity-60";

/** Adds someone to the favorites on your profile, or takes them off. */
export function FavoriteButton({ kind, id, name, isFavorite, handle }: Props) {
  const [result, setResult] = useState<FavoriteResult | null>(null);
  const [isPending, startTransition] = useTransition();

  // Next.js keeps this page around, hidden, while people visit others. What it
  // said may not be true any more when they come back.
  useEffect(() => () => setResult(null), []);

  function run() {
    startTransition(async () => {
      setResult(
        await changeFavorite(kind, id, !isFavorite).catch(() => ({
          error: "We couldn't reach Anistub. Check your connection.",
        })),
      );
    });
  }

  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
      <button disabled={isPending} onClick={run} className={FAVORITE_LOOK}>
        <Heart isFilled={isFavorite} />
        <span>
          {isFavorite ? "Remove from favorites" : "Add to favorites"}
          <span className="sr-only">: {name}</span>
        </span>
      </button>
      <p role="status" className="text-sm empty:sr-only">
        {result && "error" in result && (
          <>
            {result.error}{" "}
            {result.isFull && (
              <Link
                href="/account/profile#favorites"
                className="underline hover:text-accent-ink"
              >
                Make room
              </Link>
            )}
          </>
        )}
        {result && "isFavorite" in result && (
          <>
            {result.isFavorite ? "Added to" : "Taken off"}{" "}
            <Link
              href={`/u/${handle}`}
              className="underline hover:text-accent-ink"
            >
              your profile
            </Link>
            .
          </>
        )}
      </p>
    </div>
  );
}

export function Heart({ isFilled = false }: { isFilled?: boolean }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      className={`size-5 shrink-0 stroke-current stroke-2 ${isFilled ? "fill-current" : "fill-none"}`}
    >
      <path d="M12 20S3.5 15 3.5 9A4.5 4.5 0 0 1 12 7a4.5 4.5 0 0 1 8.5 2C20.5 15 12 20 12 20z" />
    </svg>
  );
}
