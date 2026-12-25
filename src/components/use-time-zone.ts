"use client";

import { useSyncExternalStore } from "react";

const noSubscription = () => () => {};

/** The visitor's time zone once the page has loaded, and UTC until then. */
export const useTimeZone = () =>
  useSyncExternalStore(
    noSubscription,
    () => Intl.DateTimeFormat().resolvedOptions().timeZone,
    () => "UTC",
  );
