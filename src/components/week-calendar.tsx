"use client";

import { useSyncExternalStore } from "react";
import { accentStyle } from "@/lib/accent";
import { weekOf } from "@/lib/calendar";
import { displayTitle } from "@/lib/format";
import { smallCover } from "@/lib/image-sizes";
import type { Airing } from "@/lib/types";
import { CutImage } from "./ticket";
import Link from "./quiet-link";

const noSubscription = () => () => {};

type Props = { airings: Airing[]; now: number };

/** A week of episodes, in the viewer's time zone once the page has loaded. */
export function WeekCalendar({ airings, now }: Props) {
  const timeZone = useSyncExternalStore(
    noSubscription,
    () => Intl.DateTimeFormat().resolvedOptions().timeZone,
    () => "UTC",
  );
  const time = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hour: "numeric",
    minute: "2-digit",
  });
  const week = weekOf(airings, timeZone, now);

  return (
    <>
      <p className="mt-3 text-muted">
        Times are for {timeZone.replaceAll("_", " ")}.
      </p>
      <nav
        aria-label="Days"
        className="sticky top-0 z-20 -mx-4 mt-6 flex gap-2 overflow-x-auto bg-page px-4 py-3 sm:mx-0 sm:px-0"
      >
        {week.map((day) => (
          <a
            key={day.key}
            href={`#${day.key}`}
            className="shrink-0 rounded-full bg-panel px-4 py-1.5 text-sm font-semibold hover:bg-accent hover:text-ink"
          >
            {day.weekday}
          </a>
        ))}
      </nav>
      {week.map((day) => (
        <section key={day.key} id={day.key} className="scroll-mt-20 pt-8">
          <h2 className="font-display text-2xl font-bold">
            {day.weekday}{" "}
            <span className="font-sans text-base font-normal text-muted">
              {day.date}
            </span>
          </h2>
          {day.airings.length === 0 ? (
            <p className="mt-4 text-muted">No episodes scheduled.</p>
          ) : (
            <ul className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {day.airings.map((airing) => (
                <li
                  key={`${airing.id} ${airing.episode}`}
                  style={accentStyle(airing.coverImage.color)}
                  className="ticket-wide group relative flex h-28"
                >
                  <div className="ticket-body flex min-w-0 flex-1 overflow-hidden rounded-l-lg bg-panel">
                    <CutImage
                      src={airing.coverImage.extraLarge}
                      color={airing.coverImage.color}
                      sizes={smallCover("80px")}
                      className="w-20"
                    />
                    <div className="min-w-0 flex-1 self-center py-3 pr-3 pl-2">
                      <h3 className="line-clamp-2 leading-snug font-semibold group-hover:text-accent-ink">
                        <Link
                          href={`/anime/${airing.id}`}
                          className="after:absolute after:inset-0"
                        >
                          {displayTitle(airing.title)}
                        </Link>
                      </h3>
                      <p className="mt-1 text-sm text-muted">
                        {airing.isFinale ? "Finale, episode" : "Episode"}{" "}
                        {airing.episode}
                      </p>
                    </div>
                  </div>
                  <div className="ticket-stub pointer-events-none grid w-24 shrink-0 place-items-center rounded-r-lg border-l-2 border-dashed border-ink/35 bg-accent text-center text-ink">
                    <time
                      dateTime={new Date(airing.airingAt * 1000).toISOString()}
                      className="font-display font-bold"
                    >
                      {time.format(airing.airingAt * 1000)}
                      {airing.airingAt * 1000 < now && (
                        <span className="block font-sans text-sm font-semibold">
                          Out now
                        </span>
                      )}
                    </time>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      ))}
    </>
  );
}
