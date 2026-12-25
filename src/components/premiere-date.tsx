"use client";

import { dayOf } from "@/lib/premiere";
import { premiereStub } from "@/lib/ticket";
import { countdown, dateStub, type UpcomingAnime } from "@/lib/upcoming";
import { TicketStub } from "./ticket";
import { useTimeZone } from "./use-time-zone";

type Dates = Pick<UpcomingAnime, "startDate" | "airingAt">;

/** The day of the first episode where the visitor is, if its time is known. */
const premiereDay = ({ startDate, airingAt }: Dates, timeZone: string) =>
  airingAt ? dayOf(new Date(airingAt * 1000), timeZone) : startDate;

export function DateLines({ small, ...dates }: Dates & { small?: true }) {
  const [top, main] = dateStub(premiereDay(dates, useTimeZone()));
  return (
    <span className="flex flex-col">
      {top && (
        <span className="text-sm leading-tight font-semibold">{top}</span>
      )}{" "}
      <span
        className={`font-display leading-none font-extrabold ${small && main.length > 2 ? "text-xl" : "text-3xl"}`}
      >
        {main}
      </span>
    </span>
  );
}

/** How many days are left, on a pill. */
export function Wait({ now, ...dates }: Dates & { now: number }) {
  const timeZone = useTimeZone();
  const today = dayOf(new Date(now), timeZone);
  const wait = countdown(premiereDay(dates, timeZone), today);
  return (
    wait && (
      <p className="absolute top-3 right-3 rounded-full bg-sun px-3 py-1 text-sm font-bold text-ink">
        {wait}
      </p>
    )
  );
}

/** The stub on an anime's page before it starts. */
export function PremiereStub({
  airingAt,
  className,
}: {
  airingAt: number;
  className: string;
}) {
  const startDate = dayOf(new Date(airingAt * 1000), useTimeZone());
  const stub = premiereStub({ startDate, season: null, seasonYear: null });
  return <TicketStub stub={stub} className={className} />;
}
