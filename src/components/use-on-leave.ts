import { useEffect, useEffectEvent } from "react";

/**
 * Next.js keeps a page around, hidden, while people visit others. This clears
 * what it said, which may not be true any more when they come back.
 */
export function useOnLeave(clear: () => void) {
  const onLeave = useEffectEvent(clear);
  useEffect(() => () => onLeave(), []);
}
