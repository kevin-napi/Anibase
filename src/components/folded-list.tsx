"use client";

import { useState, type ReactNode } from "react";

type Props = {
  /** How many items there are; past the first six, they're hidden at first. */
  count: number;
  className: string;
  children: ReactNode;
};

/** A list that shows six items until you ask for the rest. */
export function FoldedList({ count, className, children }: Props) {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <>
      <ul
        className={`${className} ${isOpen ? "" : "[&>:nth-child(n+7)]:hidden"}`}
      >
        {children}
      </ul>
      {count > 6 && (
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
