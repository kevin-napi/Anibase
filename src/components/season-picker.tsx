"use client";

import { Suspense, useState, useTransition, type ReactNode } from "react";
import { homeSeasons, seasonName, type SeasonOfYear } from "@/lib/format";
import { searchHref } from "@/lib/search";
import { HomeSection } from "./home-section";
import { loadSeason } from "./season-actions";

type Props = {
  current: SeasonOfYear;
  /** The current season's tickets. */
  children: ReactNode;
};

/** This season's tickets, with buttons to swap them for another season's. */
export function SeasonPicker({ current, children }: Props) {
  const [picked, setPicked] = useState(current);
  const [loaded, setLoaded] = useState<Record<string, ReactNode>>({});
  const [, startTransition] = useTransition();
  const name = seasonName(picked);
  const isCurrent = name === seasonName(current);
  // Undefined while they're on their way, and null when that failed.
  const tickets = isCurrent ? children : loaded[name];

  function pick(season: SeasonOfYear) {
    setPicked(season);
    const name = seasonName(season);
    if (name === seasonName(current)) return;
    // Only a failed one is worth another try.
    if (name in loaded && loaded[name] !== null) return;
    setLoaded((all) => ({ ...all, [name]: undefined }));
    startTransition(async () => {
      const tickets = await loadSeason(name).catch(() => null);
      // Again, as a transition ends at an await. Without one, the page would
      // make way for its skeleton while the tickets get ready.
      startTransition(() => setLoaded((all) => ({ ...all, [name]: tickets })));
    });
  }

  return (
    <HomeSection
      title={isCurrent ? "This season" : name}
      href={searchHref(picked)}
    >
      <div
        role="group"
        aria-label="Seasons"
        className="mb-6 flex flex-wrap gap-2"
      >
        {homeSeasons(current).map((season) => {
          const label = seasonName(season);
          return (
            <button
              key={label}
              aria-pressed={label === name}
              onClick={() => pick(season)}
              className={`cursor-pointer rounded-full px-4 py-1.5 text-sm font-semibold hover:bg-fg hover:text-page ${label === name ? "bg-accent text-ink" : "bg-panel"}`}
            >
              {label}
            </button>
          );
        })}
      </div>
      <p role="status" className="sr-only">
        {tickets === undefined
          ? `Loading ${name}`
          : !isCurrent && tickets && `Showing ${name}`}
      </p>
      {tickets === undefined ? (
        <TicketsSkeleton />
      ) : (
        <Suspense key={name} fallback={<TicketsSkeleton />}>
          {tickets ?? (
            <p role="alert">
              {name} isn&apos;t loading right now. Wait a minute, then press its
              button again.
            </p>
          )}
        </Suspense>
      )}
    </HomeSection>
  );
}

/** As tall as the tickets, so that the page below doesn't jump. */
function TicketsSkeleton() {
  return (
    <div
      aria-hidden
      className="grid animate-pulse grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3"
    >
      {Array.from({ length: 12 }, (_, i) => (
        <div key={i} className="h-63.5 rounded-lg bg-panel" />
      ))}
    </div>
  );
}
