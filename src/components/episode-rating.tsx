"use client";

import Link from "next/link";
import { useState } from "react";
import { averageOf, SCORES } from "@/lib/episodes";
import { rateEpisode } from "@/lib/forum-actions";
import type { EpisodeRatings } from "@/lib/forum-data";
import { Emote } from "./emote";
import { useForumAction } from "./use-forum-action";

const LINK = "text-sm text-muted underline hover:text-accent-ink";
const FACE =
  "flex h-full w-full flex-col items-center gap-2 rounded-lg border border-line px-0.5 py-2.5 text-center text-sm leading-tight font-semibold hover:border-accent hover:text-accent-ink disabled:opacity-60 aria-pressed:border-accent aria-pressed:bg-page";

type Props = {
  topicId: number;
  ratings: EpisodeRatings;
  /** Closed topics keep their ratings but take no new ones. */
  isClosed: boolean;
  /** Set for people who have to sign in to rate. */
  signInHref: string | null;
};

/** Five faces to rate an episode with, or what everyone thought of it. */
export function EpisodeRating({
  topicId,
  ratings: { counts, own },
  isClosed,
  signInHref,
}: Props) {
  const [isRating, setIsRating] = useState(own === null);
  const { error, isPending, run } = useForumAction();
  const total = counts.reduce((sum, count) => sum + count, 0);
  const average = averageOf(counts);
  const most = Math.max(...counts);

  return (
    <section
      aria-label="Rating"
      className="mt-6 max-w-2xl rounded-lg bg-panel p-5 shadow-[0_3px_0_var(--color-line)] sm:px-6"
    >
      {isRating && !isClosed ? (
        <>
          <h2 className="font-display text-xl font-bold">
            How was this episode?
          </h2>
          <ul className="mt-3.5 grid grid-cols-5 gap-1.5">
            {SCORES.map(({ score, emote, label }) => {
              const face = (
                <>
                  <span aria-hidden>
                    <Emote name={emote} className="size-11" />
                  </span>
                  {label}
                </>
              );
              return (
                <li key={score}>
                  {signInHref ? (
                    <Link href={signInHref} className={FACE}>
                      {face}
                    </Link>
                  ) : (
                    <button
                      disabled={isPending}
                      aria-pressed={score === own}
                      onClick={() =>
                        run(
                          () => rateEpisode(topicId, score),
                          () => setIsRating(false),
                        )
                      }
                      className={FACE}
                    >
                      {face}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
          <button
            onClick={() => setIsRating(false)}
            className={`mt-3.5 ${LINK}`}
          >
            See results
          </button>
        </>
      ) : (
        <>
          <h2 className="sr-only">What people thought of this episode</h2>
          <div className="flex flex-wrap items-center gap-x-8 gap-y-4">
            <p className="min-w-28 text-center text-sm text-muted">
              <span className="block font-display text-5xl leading-none font-extrabold text-fg">
                {average === null ? "–" : average.toFixed(1)}
              </span>
              <span className="mt-1.5 block">out of 5</span>
              {total} {total === 1 ? "rating" : "ratings"}
            </p>
            <ul className="min-w-56 flex-1 space-y-2.5">
              {SCORES.map(({ score, emote, label }) => {
                const count = counts[score - 1];
                const percent = total && Math.round((100 * count) / total);
                return (
                  <li key={score} className="flex items-center gap-2.5">
                    <span aria-hidden className="shrink-0">
                      <Emote name={emote} className="block size-6.5" />
                    </span>
                    <span className="sr-only">{label}:</span>
                    <span
                      aria-hidden
                      className="h-3 flex-1 overflow-hidden rounded-full bg-page"
                    >
                      <span
                        className={`block h-full rounded-full ${count === most ? "bg-sun" : "bg-accent"}`}
                        style={{ width: `${percent}%` }}
                      />
                    </span>
                    <span className="w-10 text-right text-sm font-semibold">
                      {percent}%
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
          <p className="mt-3 text-sm">
            {own !== null && (
              <>
                You rated it{" "}
                <strong>
                  {SCORES.find(({ score }) => score === own)?.label}
                </strong>
                .{" "}
              </>
            )}
            {!isClosed && (
              <button onClick={() => setIsRating(true)} className={LINK}>
                {own === null ? "Rate it" : "Change"}
              </button>
            )}
          </p>
        </>
      )}
      <p role="alert" className="mt-2 text-sm empty:sr-only">
        {error}
      </p>
    </section>
  );
}
