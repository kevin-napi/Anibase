import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { LoadError } from "@/components/load-error";
import { WeekCalendar } from "@/components/week-calendar";
import { getSchedule } from "@/lib/anilist";
import { scheduleRange } from "@/lib/calendar";
import { currentSeason, humanize, nextSeason } from "@/lib/format";
import { searchHref } from "@/lib/search";
import type { Airing } from "@/lib/types";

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

  const current = currentSeason(now);
  return (
    <>
      <p className="mt-4 flex flex-wrap gap-x-6 gap-y-2">
        {[current, nextSeason(current)].map(({ season, year }) => (
          <Link
            key={season}
            href={searchHref({ season, year })}
            className="underline hover:text-accent-ink"
          >
            All {humanize(season).toLowerCase()} {year} anime
          </Link>
        ))}
      </p>
      <WeekCalendar airings={airings} now={now.getTime()} />
    </>
  );
}
