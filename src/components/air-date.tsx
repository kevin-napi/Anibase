"use client";

import { shortDate } from "@/lib/format";
import { useTimeZone } from "./use-time-zone";

/** The day something airs where the visitor is. */
export function AirDate({ airingAt }: { airingAt: number }) {
  const timeZone = useTimeZone();
  const at = new Date(airingAt * 1000);
  return <time dateTime={at.toISOString()}>{shortDate(at, timeZone)}</time>;
}
