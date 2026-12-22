"use client";

import { useState, type ReactNode } from "react";

type Props = { what: string; children: ReactNode };

/** Keeps what a blocked person wrote out of sight until it's asked for. */
export function Blocked({ what, children }: Props) {
  const [isShown, setIsShown] = useState(false);
  if (isShown) return children;
  return (
    <p className="text-muted">
      You blocked the person who wrote this.{" "}
      <button
        onClick={() => setIsShown(true)}
        className="underline hover:text-accent-ink"
      >
        Show the {what}
      </button>
    </p>
  );
}
