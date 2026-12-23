"use client";

import { useRef, useState, type ReactNode } from "react";

type Props = {
  /** The tickets phones show at first, then the others, as list items. */
  first: ReactNode;
  others: ReactNode;
  /** The wide ticket at the end. */
  last: ReactNode;
  moreLabel: string;
};

/** A wall of tickets. Phones start with a few and unfold the others. */
export function GenreWall({ first, others, last, moreLabel }: Props) {
  const [isOpen, setIsOpen] = useState(false);
  const list = useRef<HTMLUListElement>(null);

  function open() {
    // The button goes away, so whoever used it continues at the new tickets.
    const next = list.current?.querySelector<HTMLElement>("[data-more] a");
    setIsOpen(true);
    requestAnimationFrame(() => next?.focus({ preventScroll: true }));
  }

  return (
    <ul
      ref={list}
      data-open={isOpen || undefined}
      className="group/wall grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 md:grid-cols-4 lg:grid-cols-5"
    >
      {first}
      {!isOpen && (
        <li className="h-28 sm:hidden">
          <button
            type="button"
            onClick={open}
            className="size-full cursor-pointer rounded-lg border-2 border-dashed border-muted font-display text-lg leading-tight font-bold hover:bg-panel"
          >
            {moreLabel}
          </button>
        </li>
      )}
      {others}
      {last}
    </ul>
  );
}
