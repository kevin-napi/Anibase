"use client";

import { unbanPerson } from "@/lib/ban-actions";
import { DecisionButtons } from "./decision-buttons";

export function UnbanButton({
  userId,
  isMute,
}: {
  userId: string;
  isMute: boolean;
}) {
  return (
    <DecisionButtons
      decide={() => unbanPerson(userId)}
      choices={[
        { decision: "unban", label: `Lift the ${isMute ? "mute" : "ban"}` },
      ]}
    />
  );
}
