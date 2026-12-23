"use client";

import { useState } from "react";

/** About what fits in the lines that show before opening it. */
const SHORT = 440;

export function Synopsis({ text }: { text: string }) {
  const [isOpen, setIsOpen] = useState(false);
  const isLong = text.length > SHORT || text.split("\n").length > 5;
  return (
    <div className="max-w-3xl">
      <p
        className={`leading-normal whitespace-pre-line ${isLong && !isOpen ? "line-clamp-4" : ""}`}
      >
        {text}
      </p>
      {isLong && (
        <button
          type="button"
          aria-expanded={isOpen}
          onClick={() => setIsOpen(!isOpen)}
          className="cursor-pointer py-1 text-sm underline hover:text-accent-ink"
        >
          {isOpen ? "Show less" : "Read more"}
        </button>
      )}
    </div>
  );
}
