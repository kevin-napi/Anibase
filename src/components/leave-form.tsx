"use client";

import type { ReactNode } from "react";
import { forgetDrafts } from "@/lib/drafts";

type Props = {
  /** Signs out or deletes the account. */
  action: () => Promise<void>;
  className?: string;
  children: ReactNode;
};

export function LeaveForm({ action, className, children }: Props) {
  return (
    <form action={action} onSubmit={forgetDrafts} className={className}>
      {children}
    </form>
  );
}
