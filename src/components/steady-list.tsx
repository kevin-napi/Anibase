"use client";

import { useLayoutEffect, useRef, type ComponentProps } from "react";

/** Longer than between the taps of a double tap. */
const SETTLE_MS = 500;

type Props = Omit<ComponentProps<"ul">, "ref" | "onFocus"> & {
  /** Changes whenever an item moves or shows something else. */
  order: string;
};

/**
 * A list whose items change when they're used. Right after that it ignores clicks,
 * so that a double tap doesn't also hit what is in the same place now. Someone on
 * a keyboard stays where they were when what they used is gone.
 */
export function SteadyList({ order, ...props }: Props) {
  const list = useRef<HTMLUListElement>(null);
  const last = useRef(order);
  const movedAt = useRef(-Infinity);
  /** What had the focus last, its item, and which one that was. */
  const focused = useRef<{ at: Element; item: Element; index: number }>(null);

  // Before anyone can see it, so before they can click on it.
  useLayoutEffect(() => {
    if (last.current !== order) movedAt.current = performance.now();
    last.current = order;
  }, [order]);

  useLayoutEffect(() => {
    if (!list.current || !focused.current) return;
    const { at, item, index } = focused.current;
    const items = [...list.current.children];
    if (at.isConnected) {
      focused.current.index = items.indexOf(item);
      return;
    }
    focused.current = null;
    // They went somewhere else in the meantime.
    if (document.activeElement !== document.body) return;
    const next = item.isConnected
      ? item
      : items[Math.min(index, items.length - 1)];
    const target =
      next?.querySelector<HTMLElement>("button") ??
      next?.querySelector<HTMLElement>("a");
    target?.focus({ preventScroll: true });
  }, [order]);

  return (
    <ul
      {...props}
      ref={list}
      onFocus={({ target, currentTarget }) => {
        const index = [...currentTarget.children].findIndex((item) =>
          item.contains(target),
        );
        const item = currentTarget.children[index];
        focused.current = item ? { at: target, item, index } : null;
      }}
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
