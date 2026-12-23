"use client";

import { useEffect, useState } from "react";
import { countdown } from "@/lib/media-extras";

type Props = {
  episode: number;
  isFinale: boolean;
  /** In Unix seconds. */
  airingAt: number;
  /** When the server made this page, so both start with the same numbers. */
  now: number;
};

/** A station's flap display, counting down to the next episode. */
export function ArrivalsBoard({ episode, isFinale, airingAt, now }: Props) {
  const [time, setTime] = useState(now);
  useEffect(() => {
    const timer = setInterval(() => setTime(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const isOut = time >= airingAt * 1000;
  // Only the browser knows the time zone, so this waits for its first tick.
  const when =
    time === now
      ? "\u00a0"
      : new Intl.DateTimeFormat("en-US", {
          weekday: "short",
          month: "short",
          day: "numeric",
          hour: "numeric",
          minute: "2-digit",
        }).format(airingAt * 1000);

  return (
    <section
      aria-label="Next episode"
      className="rounded-lg bg-ink p-4 text-white shadow-[0_3px_0_var(--color-line)] ring-1 ring-line/40"
    >
      <h2 className="flex items-baseline justify-between gap-2 font-semibold">
        Episode {episode}
        {isFinale && (
          <span className="rounded-full bg-accent px-2 text-xs/5 text-ink">
            Finale
          </span>
        )}
      </h2>
      {isOut ? (
        <p className="mt-2 font-display text-2xl font-extrabold text-accent">
          Now arriving
        </p>
      ) : (
        <>
          <p className="text-sm text-white/75">arrives in</p>
          <div role="timer" className="mt-2 grid grid-cols-4 gap-1.5">
            {Object.entries(countdown(airingAt, time)).map(([unit, value]) => (
              <div key={unit} className="flex flex-col-reverse text-center">
                <span className="mt-1 text-xs text-white/75">{unit}</span>
                {/* The line across is where the flap folds. */}
                <span className="rounded-md bg-[linear-gradient(#2b4a66_calc(50%-1px),#0a2032_calc(50%-1px)_calc(50%+1px),#23405a_calc(50%+1px))] py-1.5 font-display text-xl leading-none font-extrabold text-accent tabular-nums">
                  {String(value).padStart(2, "0")}
                </span>
              </div>
            ))}
          </div>
        </>
      )}
      <p className="mt-2 text-sm text-white/75">{when}</p>
    </section>
  );
}
