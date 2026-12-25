"use client";

import { useSyncExternalStore } from "react";
import { usableTimeZone } from "@/lib/premiere";

const noSubscription = () => () => {};

let known: string | undefined;
const timeZone = () =>
  (known ??= usableTimeZone(Intl.DateTimeFormat().resolvedOptions().timeZone));

/** The visitor's time zone once the page has loaded, and UTC until then. */
export const useTimeZone = () =>
  useSyncExternalStore(noSubscription, timeZone, () => "UTC");
