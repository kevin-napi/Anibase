"use client";

import { useState, type ReactNode } from "react";

/** Text that stays covered until someone asks to see it. */
export function Spoiler({ children }: { children: ReactNode }) {
  const [isShown, setIsShown] = useState(false);
  if (isShown) return <span className="bg-page px-1">{children}</span>;
  return (
    <button
      type="button"
      onClick={() => setIsShown(true)}
      className="rounded-sm bg-fg px-2 text-sm font-semibold text-page"
    >
      Show spoiler
    </button>
  );
}
