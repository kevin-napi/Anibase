"use client";

import { unblock } from "@/lib/friend-actions";
import { DecisionButtons } from "./decision-buttons";

export function UnblockButton({ userId }: { userId: string }) {
  return (
    <DecisionButtons
      decide={() => unblock(userId)}
      choices={[{ decision: "unblock", label: "Unblock" }]}
    />
  );
}
