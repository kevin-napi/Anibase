import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { LoadError } from "@/components/load-error";
import { WeekCalendar } from "@/components/week-calendar";
import { getSchedule } from "@/lib/anilist";
import { scheduleRange } from "@/lib/calendar";
import { currentSeason } from "@/lib/format";
import type { Airing } from "@/lib/types";
import { comingSeasons, upcomingTitle } from "@/lib/upcoming";

export const metadata: Metadata = {
  title: "Calendar",
  description: "Which anime episodes air on which day this week.",
};

export default function CalendarPage() {
  return (
    <div className="mx-auto max-w-7xl px-4 pt-10 sm:px-6">
      <h1 className="font-display text-4xl font-extrabold">Airing this week</h1>
      <Suspense
        fallback={
          <div
            role="status"
            className="mt-8 h-96 animate-pulse rounded-lg bg-panel"
          >
            <span className="sr-only">Loading the calendar</span>
          </div>
        }
      >
        <Week />
      </Suspense>
    </div>
  );
}

async function Week() {
  await connection();
  const now = new Date();
  const { from, to } = scheduleRange(now);
  let airings: Airing[];
  try {
    airings = await getSchedule(from, to);
  } catch (error) {
    console.error(error);
    return <LoadError />;
  }

  return (
    <>
      <Link
        href="/upcoming"
        className="ticket-wide paper-shadow group mt-6 flex max-w-xl"
      >
        <span className="ticket-body flex-1 rounded-l-lg bg-panel px-5 py-3">
          <span className="block font-display text-lg font-bold group-hover:text-accent-ink">
            {upcomingTitle(comingSeasons(currentSeason(now)))}
          </span>
          <span className="block text-sm text-muted">
            The next four seasons, and what has no date yet
          </span>
        </span>
        <span className="ticket-stub flex w-20 shrink-0 origin-bottom-left items-center justify-center rounded-r-lg border-l-2 border-dashed border-ink/35 bg-accent font-semibold text-ink transition-transform duration-300 group-hover:rotate-3">
          Look
        </span>
      </Link>
      <WeekCalendar airings={airings} now={now.getTime()} />
    </>
  );
}
