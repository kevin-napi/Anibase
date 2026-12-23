import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { unstable_rethrow } from "next/navigation";
import { Suspense } from "react";
import { LoadError } from "@/components/load-error";
import { SeasonScene, type Scene } from "@/components/season-scene";
import {
  RowTicket,
  TallTicket,
  type Viewer,
} from "@/components/upcoming-ticket";
import { getDb } from "@/db";
import { getUpcoming } from "@/lib/anilist";
import { getCurrentUser } from "@/lib/auth";
import { currentSeason, humanize } from "@/lib/format";
import { getEntries } from "@/lib/list-data";
import { searchHref } from "@/lib/search";
import type { Season } from "@/lib/types";
import {
  comingBack,
  comingSeasons,
  upcomingTitle,
  type Entries,
  type UpcomingGroup,
} from "@/lib/upcoming";

export const metadata: Metadata = {
  title: "Upcoming anime",
  description:
    "Anime coming in the next four seasons, and those without a date yet.",
};

const TALL = 3;
const ROWS = 6;
const ROW_GRID =
  "grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-3";
const WIDTH = "mx-auto max-w-7xl px-4 sm:px-6";

const MONTHS: Record<Season, string> = {
  WINTER: "January to March",
  SPRING: "April to June",
  SUMMER: "July to September",
  FALL: "October to December",
};

export default function UpcomingPage() {
  return (
    <Suspense
      fallback={
        <div role="status" className={`${WIDTH} pt-10`}>
          <div className="h-10 w-72 animate-pulse rounded bg-panel" />
          <div className="mt-8 h-96 animate-pulse rounded-lg bg-panel" />
          <span className="sr-only">Loading upcoming anime</span>
        </div>
      }
    >
      <Upcoming />
    </Suspense>
  );
}

/** What the visitor has on their list: null if they aren't signed in. */
async function loadEntries(ids: number[]): Promise<Entries | null | undefined> {
  if (!getDb()) return undefined;
  try {
    const user = await getCurrentUser();
    return user && (await getEntries(user.id, ids));
  } catch (error) {
    unstable_rethrow(error); // Next.js signals prerendering with errors.
    console.error("Could not load the list for upcoming anime", error);
    return undefined;
  }
}

async function Upcoming() {
  await connection();
  const now = new Date();
  const seasons = comingSeasons(currentSeason(now));
  let data: Awaited<ReturnType<typeof getUpcoming>>;
  try {
    data = await getUpcoming(seasons);
  } catch (error) {
    console.error(error);
    return <LoadError />;
  }

  const all = [...data.seasons, data.undated].flatMap(({ anime }) => anime);
  const entries = await loadEntries(
    all.flatMap(({ id, prequels }) => [id, ...prequels]),
  );
  const back = entries ? comingBack(all, entries).slice(0, ROWS) : [];

  const stops: Stop[] = [
    ...seasons.map(({ season, year }, i) => ({
      scene: season,
      tab: humanize(season),
      name: `${humanize(season)} ${year}`,
      note: MONTHS[season],
      href: searchHref({ season, year }),
      group: data.seasons[i],
    })),
    {
      scene: "TBA" as const,
      tab: "No date yet",
      name: "No date yet",
      note: "Announced, but not when exactly",
      group: data.undated,
    },
  ].filter(({ group }) => group.anime.length > 0);

  return (
    <>
      <div className={`${WIDTH} pt-10`}>
        <h1 className="font-display text-4xl font-extrabold">
          {upcomingTitle(seasons)}
        </h1>
        <nav aria-label="Seasons" className="mt-5 flex flex-wrap gap-2.5">
          {stops.map(({ scene, tab, group }) => (
            <a
              key={scene}
              href={`#${scene.toLowerCase()}`}
              className="rounded-full bg-panel px-4 py-2 font-semibold hover:bg-accent hover:text-ink"
            >
              {tab}{" "}
              <span className="ml-1 text-sm font-normal">{amount(group)}</span>
            </a>
          ))}
        </nav>
        {back.length > 0 && (
          <section aria-labelledby="back" className="mt-8">
            <h2 id="back" className="mb-4 font-display text-2xl font-bold">
              Coming back for you
            </h2>
            <div className={ROW_GRID}>
              {back.map(({ anime, reason }) => (
                <RowTicket key={anime.id} anime={anime} note={reason} />
              ))}
            </div>
          </section>
        )}
      </div>
      {stops.map((stop) => (
        <SeasonStop
          key={stop.scene}
          stop={stop}
          entries={entries}
          now={now.getTime()}
        />
      ))}
    </>
  );
}

type Stop = {
  scene: Scene;
  tab: string;
  name: string;
  note: string;
  /** Where to see the rest. Without it, they unfold on the page. */
  href?: string;
  group: UpcomingGroup;
};

const amount = ({ anime, hasMore }: UpcomingGroup) =>
  `${anime.length}${hasMore ? "+" : ""}`;

type StopProps = {
  stop: Stop;
  entries: Entries | null | undefined;
  now: number;
};

function SeasonStop({ stop, entries, now }: StopProps) {
  const { scene, name, note, href, group } = stop;
  const id = scene.toLowerCase();
  const rest = group.anime.slice(TALL + ROWS);
  const viewer = (mediaId: number): Viewer =>
    entries
      ? { status: entries.get(mediaId)?.status ?? null }
      : entries === null
        ? "signed out"
        : undefined;
  return (
    <section id={id} aria-labelledby={`${id}-name`} className="mt-12">
      <SeasonScene scene={scene}>
        <h2
          id={`${id}-name`}
          className="font-display text-4xl font-extrabold sm:text-5xl"
        >
          {name}
        </h2>
        <p className="mt-2 font-medium">
          {note}, {amount(group)} anime
        </p>
      </SeasonScene>
      <div className={WIDTH}>
        <ul className="-mx-4 mt-8 flex snap-x scroll-px-4 gap-4 overflow-x-auto px-4 pb-4 sm:mx-0 sm:grid sm:grid-cols-3 sm:gap-6 sm:overflow-visible sm:px-0">
          {group.anime.slice(0, TALL).map((anime) => (
            <li key={anime.id} className="w-64 shrink-0 snap-start sm:w-auto">
              <TallTicket anime={anime} viewer={viewer(anime.id)} now={now} />
            </li>
          ))}
        </ul>
        <div className={`${ROW_GRID} mt-3`}>
          {group.anime.slice(TALL, TALL + ROWS).map((anime) => (
            <RowTicket key={anime.id} anime={anime} />
          ))}
        </div>
        {rest.length > 0 &&
          (href ? (
            <p className="mt-5">
              <Link href={href} className="underline hover:text-accent-ink">
                See all of {name}
              </Link>
            </p>
          ) : (
            <details className="mt-5">
              <summary className="cursor-pointer underline hover:text-accent-ink">
                Show {rest.length} more without a date
              </summary>
              <div className={`${ROW_GRID} mt-5`}>
                {rest.map((anime) => (
                  <RowTicket key={anime.id} anime={anime} />
                ))}
              </div>
            </details>
          ))}
      </div>
    </section>
  );
}
