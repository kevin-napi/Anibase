import { useLayoutEffect, useRef, type MouseEvent } from "react";

/** Longer than between the taps of a double tap. */
export const SETTLE_MS = 500;

/**
 * For things that change or show up where someone just clicked. Returns an
 * onClickCapture that ignores clicks right after `shown` changed, so that a
 * double tap doesn't also hit what is in the same place now.
 */
export function useSettledClicks(shown: unknown) {
  const last = useRef(shown);
  const changedAt = useRef(-Infinity);
  // Before anyone can see it, so before they can click on it.
  useLayoutEffect(() => {
    if (last.current !== shown) changedAt.current = performance.now();
    last.current = shown;
  }, [shown]);
  return (event: MouseEvent) => {
    // Keyboards, which send no count, go where the focus is.
    if (event.detail === 0) return;
    if (performance.now() - changedAt.current > SETTLE_MS) return;
    event.preventDefault();
    event.stopPropagation();
  };
}
