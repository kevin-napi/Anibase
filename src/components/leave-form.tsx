"use client";

import type { ReactNode } from "react";
import { forgetDrafts, setLeaving } from "@/lib/drafts";
import { forgetAccount } from "./same-account";

type Props = {
  /** Signs out or deletes the account. */
  action: () => Promise<void>;
  className?: string;
  children: ReactNode;
};

/**
 * Loads a whole new page afterwards, as Next.js keeps the pages someone looked
 * at, and what's on them, until then.
 */
export function LeaveForm({ action, className, children }: Props) {
  async function leave() {
    setLeaving(true);
    try {
      await action();
    } catch (error) {
      setLeaving(false);
      throw error; // Next.js goes to another page with errors too.
    }
    forgetDrafts();
    forgetAccount();
    window.location.replace("/");
  }

  return (
    <form action={leave} className={className}>
      {children}
    </form>
  );
}
