"use client";

import { useEffect, useState } from "react";
import { countdown, weekProgress } from "@/lib/media-extras";

type Props = {
  episode: number;
  isFinale: boolean;
  /** In Unix seconds. */
  airingAt: number;
  /** When the server made this page, so both start with the same numbers. */
  now: number;
};

/** Counts down to the next episode, with a train on its way there. */
export function EpisodeCountdown({ episode, isFinale, airingAt, now }: Props) {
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
      className="rounded-lg bg-panel p-4 shadow-[0_3px_0_var(--color-line)]"
    >
      <h2 className="flex items-center justify-between gap-2 text-sm font-bold">
        Episode {episode}
        {isFinale && (
          <span className="rounded-full bg-accent px-2 text-xs/5 text-ink">
            Finale
          </span>
        )}
      </h2>
      <p
        role="timer"
        className="mt-1.5 flex items-baseline gap-2.5 font-display text-3xl leading-none font-extrabold text-accent-ink tabular-nums"
      >
        {isOut
          ? "Out now"
          : countdown(airingAt, time).map(([value, unit]) => (
              <span key={unit}>
                {value}
                <span className="ml-0.5 text-base font-bold">{unit}</span>
              </span>
            ))}
      </p>
      <Track progress={weekProgress(airingAt, time)} />
      <p className="mt-2 text-sm text-muted">{when}</p>
    </section>
  );
}

function Track({ progress }: { progress: number }) {
  return (
    <div className="relative mt-3 h-5" aria-hidden>
      <div className="absolute inset-x-0 bottom-0 h-1 rounded-full bg-line" />
      <div
        className="absolute bottom-0 left-0 h-1 rounded-full bg-accent"
        style={{ width: `${progress * 100}%` }}
      />
      {/* From one end of the track to the other, without sticking out. */}
      <svg
        viewBox="0 0 80 16"
        className="absolute bottom-1 h-4 w-20"
        style={{ left: `calc(${progress} * (100% - 5rem))` }}
      >
        <path d="M30 10h6v2h-6z" className="fill-muted" />
        <path
          d="M2 2h28q2 0 2 2v11H0V4q0-2 2-2M36 2h20q12 0 23 10 2 3-2 3H34V4q0-2 2-2"
          className="fill-accent"
        />
        {/* Windows, the driver's, and a stripe. */}
        <path
          d="M4 5h4v3H4zM11 5h4v3h-4zM18 5h4v3h-4zM25 5h4v3h-4zM38 5h4v3h-4zM45 5h4v3h-4zM52 5h4v3h-4zM60 5q5 1 9 4h-9z"
          className="fill-ink"
        />
        <path d="M0 11h32v1.5H0zM34 11h43l1 1.5H34z" className="fill-white" />
      </svg>
    </div>
  );
}
