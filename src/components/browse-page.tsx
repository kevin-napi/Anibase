import { unstable_rethrow } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { getBrowseRows, getPortraits } from "@/lib/anilist";
import {
  browseRows,
  TICKET_CAST,
  type BrowseRow,
  type MediaCard,
} from "@/lib/browse";
import type { MediaKind } from "@/lib/types";
import { BrowseSearch } from "./browse-search";
import { GenreTickets } from "./genre-tickets";
import { MediaTrain } from "./media-train";
import { Clouds } from "./scenery";
import { SurpriseMachine } from "./surprise-machine";
import { ThemeTags } from "./theme-tags";

/** Null if AniList doesn't answer. */
async function loadPortraits(): Promise<Record<number, string> | null> {
  // Per request, so builds never depend on AniList being up.
  await connection();
  try {
    return await getPortraits(TICKET_CAST);
  } catch (error) {
    unstable_rethrow(error);
    console.error(error);
    return null;
  }
}

type Props = {
  kind: MediaKind;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

/** A look around the anime or manga, for those who don't know what to pick. */
export function BrowsePage({ kind, searchParams }: Props) {
  return (
    <>
      <div className="relative">
        {/* Only the clouds are cut off: the search box opens over the tickets. */}
        <div className="absolute inset-0 isolate overflow-hidden bg-sky">
          <Clouds />
        </div>
        <div className="relative mx-auto grid max-w-7xl grid-cols-[1fr_auto] items-start gap-x-4 gap-y-5 px-4 pt-6 pb-20 sm:grid-rows-[auto_1fr] sm:px-6 sm:pb-28 holiday:pt-10">
          <div>
            <h1 className="font-display text-3xl leading-none font-extrabold sm:text-5xl">
              Browse {kind}
            </h1>
            <p className="mt-3 max-w-md text-balance sm:text-lg">
              Every genre is a ticket to somewhere else. Where to?
            </p>
          </div>
          {/* Phones have no room for it beside the machine. */}
          <div className="max-sm:col-span-2 max-sm:row-start-2">
            <BrowseSearch kind={kind} />
          </div>
          <div className="sm:col-start-2 sm:row-span-2 sm:row-start-1">
            <SurpriseMachine kind={kind} />
          </div>
        </div>
      </div>
      <div className="relative -mt-12 space-y-14 sm:-mt-16">
        <section aria-label="Genres" className="mx-auto max-w-7xl px-4 sm:px-6">
          <Suspense>
            <NoSurprise searchParams={searchParams} />
          </Suspense>
          {/* Only the pictures wait. */}
          <GenreTickets kind={kind} portraits={loadPortraits()} />
        </section>
        <Suspense fallback={<TrainsOnTheirWay kind={kind} />}>
          <Trains kind={kind} />
        </Suspense>
        <ThemeTags kind={kind} />
      </div>
    </>
  );
}

const NOTICE = "rounded-lg bg-panel p-4 shadow-[0_3px_0_var(--color-line)]";

async function NoSurprise({ searchParams }: Pick<Props, "searchParams">) {
  if ((await searchParams).surprise !== "none") return null;
  return (
    <p role="status" className={`mb-4 ${NOTICE}`}>
      The machine is out of tickets right now. Wait a minute, then try again.
    </p>
  );
}

async function Trains({ kind }: Pick<Props, "kind">) {
  await connection();
  const rows: BrowseRow[] = browseRows(kind, new Date());
  let media: MediaCard[][];
  try {
    media = await getBrowseRows(
      kind,
      rows.map((row) => row.filters),
    );
  } catch (error) {
    unstable_rethrow(error);
    console.error(error);
    return (
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <p className={NOTICE}>
          Trending {kind} and the other rows aren&apos;t loading right now:
          AniList, where our data comes from, didn&apos;t respond. Wait a
          minute, then reload the page.
        </p>
      </div>
    );
  }
  return rows.map((row, i) => (
    <MediaTrain key={row.id} kind={kind} row={row} media={media[i]} />
  ));
}

/** An empty train: the title of the first row is always the same. */
function TrainsOnTheirWay({ kind }: { kind: MediaKind }) {
  const [trending] = browseRows(kind, new Date(0));
  return (
    <div role="status">
      <span className="sr-only">Loading {kind}</span>
      <MediaTrain kind={kind} row={trending} />
    </div>
  );
}
