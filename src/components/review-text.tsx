"use client";

import { useState } from "react";

const BUTTON = "mt-2 font-semibold underline hover:text-accent-ink";
/** Roughly what fits in the lines a closed review shows. */
const LONG = 600;
const MANY_LINES = 7;

/** A review's text: hidden when it has spoilers, shortened when it's long. */
export function ReviewText({
  body,
  hasSpoilers,
}: {
  body: string;
  hasSpoilers: boolean;
}) {
  const [isShown, setIsShown] = useState(!hasSpoilers);
  const [isOpen, setIsOpen] = useState(false);
  const isLong = body.length > LONG || body.split("\n").length > MANY_LINES;

  if (!isShown) {
    return (
      <p className="mt-4">
        This review has spoilers.{" "}
        <button
          onClick={() => {
            setIsShown(true);
            setIsOpen(true);
          }}
          className="font-semibold underline hover:text-accent-ink"
        >
          Show it anyway
        </button>
      </p>
    );
  }
  return (
    <div className="mt-4 max-w-prose">
      <p
        className={`leading-relaxed whitespace-pre-line wrap-anywhere ${isLong && !isOpen ? "line-clamp-7" : ""}`}
      >
        {body}
      </p>
      {isLong && (
        <button
          aria-expanded={isOpen}
          onClick={() => setIsOpen(!isOpen)}
          className={BUTTON}
        >
          {isOpen ? "Show less" : "Read all of it"}
        </button>
      )}
    </div>
  );
}
