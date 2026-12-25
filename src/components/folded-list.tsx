"use client";

import { useState, type ReactNode } from "react";

type Props = {
  /** How many items there are; past the limit, they're hidden at first. */
  count: number;
  limit?: 4 | 6;
  className: string;
  children: ReactNode;
};

/** A list that shows a few items until you ask for the rest. */
export function FoldedList({ count, limit = 6, className, children }: Props) {
  const [isOpen, setIsOpen] = useState(false);
  const folded =
    limit === 4 ? "[&>:nth-child(n+5)]:hidden" : "[&>:nth-child(n+7)]:hidden";
  return (
    <>
      <ul className={`${className} ${isOpen ? "" : folded}`}>{children}</ul>
      {count > limit && (
        <button
          type="button"
          aria-expanded={isOpen}
          onClick={() => setIsOpen(!isOpen)}
          className="mt-2 cursor-pointer py-1 text-sm underline hover:text-accent-ink"
        >
          {isOpen ? "Show fewer" : `Show all ${count}`}
        </button>
      )}
    </>
  );
}
