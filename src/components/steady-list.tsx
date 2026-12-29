"use client";

import { useEffect, useRef, type ComponentProps } from "react";

/** Longer than between the taps of a double tap. */
const SETTLE_MS = 500;

type Props = ComponentProps<"ul"> & {
  /** Changes whenever an item moves or shows something else. */
  order: string;
};

/**
 * A list whose items change when they're used. Right after that it ignores clicks,
 * so that a double tap doesn't also hit what is in the same place now.
 */
export function SteadyList({ order, ...props }: Props) {
  const last = useRef(order);
  const movedAt = useRef(-Infinity);
  useEffect(() => {
    if (last.current !== order) movedAt.current = performance.now();
    last.current = order;
  }, [order]);
  return (
    <ul
      {...props}
      onClickCapture={(event) => {
        // Keyboards, which send no count, go where the focus is.
        if (event.detail === 0) return;
        if (performance.now() - movedAt.current > SETTLE_MS) return;
        event.preventDefault();
        event.stopPropagation();
      }}
    />
  );
}
