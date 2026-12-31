"use client";

import {
  useLayoutEffect,
  useRef,
  type ComponentProps,
  type MouseEvent,
} from "react";
import { SETTLE_MS, useSettledClicks } from "./use-settled-clicks";

type Props = Omit<
  ComponentProps<"ul">,
  "ref" | "onFocus" | "onKeyDown" | "onClickCapture"
> & {
  /** Changes whenever an item moves or shows something else. */
  order: string;
};

/**
 * A list whose items change when they're used. A double tap or a key held down
 * only uses one, and someone on a keyboard keeps their place when what they used
 * is gone.
 */
export function SteadyList({ order, ...props }: Props) {
  const list = useRef<HTMLUListElement>(null);
  const ignoreEarly = useSettledClicks(order);
  /** What a keyboard was on last, its item, and which one that was. */
  const focused = useRef<{ at: Element; item: Element; index: number }>(null);
  const focusMovedAt = useRef(-Infinity);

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
    // Its link, as another press of the key shouldn't use something else.
    next?.querySelector("a")?.focus({ preventScroll: true });
    focusMovedAt.current = performance.now();
  }, [order]);

  function ignoreTooSoon(event: MouseEvent) {
    ignoreEarly(event);
    const isKeyboard = event.detail === 0;
    if (isKeyboard && performance.now() - focusMovedAt.current <= SETTLE_MS) {
      event.preventDefault();
      event.stopPropagation();
    }
  }

  return (
    <ul
      {...props}
      ref={list}
      onFocus={({ target, currentTarget }) => {
        const index = [...currentTarget.children].findIndex((item) =>
          item.contains(target),
        );
        const item = currentTarget.children[index];
        focused.current =
          item && target.matches(":focus-visible")
            ? { at: target, item, index }
            : null;
      }}
      onKeyDown={(event) => {
        if (event.repeat && event.key === "Enter") event.preventDefault();
      }}
      onClickCapture={ignoreTooSoon}
    />
  );
}
