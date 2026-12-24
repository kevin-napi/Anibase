"use client";

import { useOptimistic, useState, useTransition } from "react";
import { changeSwitch } from "@/lib/notification-actions";
import { SWITCHES, type SwitchName, type Switches } from "@/lib/notifications";
import { useOnLeave } from "./use-on-leave";

/** What someone gets notified about. Each switch saves by itself. */
export function NotificationSwitches({ saved }: { saved: Switches }) {
  const [switches, change] = useOptimistic(
    saved,
    (current, next: Partial<Switches>) => ({ ...current, ...next }),
  );
  const [, startTransition] = useTransition();
  const [error, setError] = useState("");
  useOnLeave(() => setError(""));

  function flip(name: SwitchName, isOn: boolean) {
    startTransition(async () => {
      change({ [name]: isOn });
      const result = await changeSwitch(name, isOn).catch(() => ({
        error: "That didn't save. Please try again.",
      }));
      startTransition(() => setError(result.error ?? ""));
    });
  }

  return (
    <>
      <ul className="mt-4 divide-y divide-line border-y border-line">
        {SWITCHES.map(({ name, label, about }) => (
          <li key={name}>
            <label className="flex min-h-16 cursor-pointer items-center justify-between gap-4 py-3">
              <span>
                <span id={`${name}-label`} className="block font-semibold">
                  {label}
                </span>
                <span id={`${name}-about`} className="text-sm text-muted">
                  {about}
                </span>
              </span>
              <input
                type="checkbox"
                role="switch"
                aria-labelledby={`${name}-label`}
                aria-describedby={`${name}-about`}
                checked={switches[name]}
                onChange={(event) => flip(name, event.target.checked)}
                className="relative h-7 w-12 shrink-0 cursor-pointer appearance-none rounded-full border-2 border-muted bg-page transition-colors before:absolute before:top-0.5 before:left-0.5 before:size-5 before:rounded-full before:bg-muted before:transition-transform checked:border-ink checked:bg-accent checked:before:translate-x-5 checked:before:bg-ink dark:checked:border-accent"
              />
            </label>
          </li>
        ))}
      </ul>
      <p role="alert" className="mt-2">
        {error}
      </p>
    </>
  );
}
