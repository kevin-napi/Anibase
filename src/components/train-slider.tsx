"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

type Props = {
  title: string;
  /** Beside the arrows, such as "See all". */
  link: ReactNode;
  children: ReactNode;
};

/**
 * The heading of a row, and the row that slides under it. It scrolls like
 * anything else by touch, trackpad and Tab; the arrows at its ends are for a
 * mouse.
 */
export function TrainSlider({ title, link, children }: Props) {
  const track = useRef<HTMLDivElement>(null);
  const [atStart, setAtStart] = useState(true);
  const [atEnd, setAtEnd] = useState(false);

  useEffect(() => {
    const element = track.current;
    if (!element) return;
    const update = () => {
      // Browsers round scroll positions, each in its own way.
      setAtStart(element.scrollLeft < 2);
      setAtEnd(
        element.scrollLeft + element.clientWidth > element.scrollWidth - 2,
      );
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    element.addEventListener("scroll", update, { passive: true });
    // Browsers leave what's already partly in view where it is. Only for the
    // keyboard, or a click would move what's under the mouse.
    const reveal = ({ target }: FocusEvent) => {
      if (!(target instanceof HTMLElement)) return;
      if (!target.matches(":focus-visible")) return;
      const { left, right } = target.getBoundingClientRect();
      const row = element.getBoundingClientRect();
      if (left >= row.left && right <= row.right) return;
      // In the middle, as the row then snaps to the nearest cover.
      target.scrollIntoView({ block: "nearest", inline: "center" });
    };
    element.addEventListener("focusin", reveal);
    return () => {
      observer.disconnect();
      element.removeEventListener("scroll", update);
      element.removeEventListener("focusin", reveal);
    };
  }, []);

  function slide(direction: 1 | -1) {
    const element = track.current;
    if (!element) return;
    const isCalm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    element.scrollBy({
      // It stops at the nearest carriage: the next one out of view.
      left: direction * element.clientWidth,
      behavior: isCalm ? "auto" : "smooth",
    });
  }

  return (
    <>
      <div className="mx-auto flex max-w-7xl items-center gap-x-4 px-4 sm:px-6">
        <h2 className="mr-auto font-display text-2xl leading-tight font-extrabold text-balance sm:text-3xl">
          {title}
        </h2>
        {link}
      </div>
      <div className="mx-auto mt-4 max-w-7xl sm:px-6">
        <div className="train-page relative">
          <div
            ref={track}
            className="train relative flex snap-x overflow-x-auto overscroll-x-contain pb-3 sm:snap-mandatory"
          >
            {children}
          </div>
          <Arrow
            label={`Back in ${title}`}
            isDone={atStart}
            onClick={() => slide(-1)}
            className="left-0 -translate-x-1/2"
            path="M10 3L5 8l5 5"
          />
          <Arrow
            label={`Further in ${title}`}
            isDone={atEnd}
            onClick={() => slide(1)}
            className="right-0 translate-x-1/2"
            path="M6 3l5 5-5 5"
          />
        </div>
      </div>
    </>
  );
}

type ArrowProps = {
  label: string;
  /** There's nothing more that way. */
  isDone: boolean;
  onClick: () => void;
  className: string;
  path: string;
};

function Arrow({ label, isDone, onClick, className, path }: ArrowProps) {
  return (
    <button
      type="button"
      aria-label={label}
      // Not `disabled` or gone, or the last click would lose the keyboard's
      // place, and one more would open the cover behind it.
      aria-disabled={isDone}
      onClick={onClick}
      className={`train-arrow absolute grid size-12 cursor-pointer place-items-center rounded-full border-2 border-page bg-accent text-ink hover:bg-sun aria-disabled:cursor-default aria-disabled:bg-panel aria-disabled:text-muted max-sm:hidden ${className}`}
    >
      <svg
        aria-hidden
        viewBox="0 0 16 16"
        className="size-5 fill-none stroke-current stroke-2"
      >
        <path d={path} />
      </svg>
    </button>
  );
}
