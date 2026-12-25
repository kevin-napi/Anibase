"use client";

import { useSyncExternalStore } from "react";
import { shortDate } from "@/lib/format";

const never = () => () => {};

/** The day something airs where the visitor is; until that's known, in UTC. */
export function AirDate({ airingAt }: { airingAt: number }) {
  const at = new Date(airingAt * 1000);
  const day = useSyncExternalStore(
    never,
    () => shortDate(at),
    () => shortDate(at, "UTC"),
  );
  return <time dateTime={at.toISOString()}>{day}</time>;
}
