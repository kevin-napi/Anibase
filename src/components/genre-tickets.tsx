import Image from "next/image";
import { Suspense } from "react";
import { GENRE_TICKETS, type GenreTicket } from "@/lib/browse";
import { searchHref } from "@/lib/search";
import { smallCover } from "@/lib/image-sizes";
import type { MediaKind } from "@/lib/types";
import { GenreScene } from "./genre-scene";
import { GenreWall } from "./genre-wall";
import { FAR_HOUSES, NEAR_HOUSES } from "./scenery";
import Link from "./quiet-link";

const PHONE_TICKETS = 9;
const HEIGHT = "h-28 sm:h-34";

type Props = {
  kind: MediaKind;
  /** Comes later than the tickets, or never if AniList is down. */
  portraits: Promise<Record<number, string> | null>;
};

/** A ticket to each genre, and one to everything. */
export function GenreTickets({ kind, portraits }: Props) {
  const ticket = (it: GenreTicket) => (
    <Ticket key={it.genre} kind={kind} ticket={it} portraits={portraits} />
  );
  return (
    <GenreWall
      first={GENRE_TICKETS.slice(0, PHONE_TICKETS).map(ticket)}
      others={GENRE_TICKETS.slice(PHONE_TICKETS).map((it) => (
        <Ticket
          key={it.genre}
          kind={kind}
          ticket={it}
          portraits={portraits}
          isExtra
        />
      ))}
      last={<EverythingTicket kind={kind} />}
      moreLabel={`All ${GENRE_TICKETS.length} genres`}
    />
  );
}

const LIFT =
  "transition-transform duration-300 group-hover:-translate-y-1 group-hover:-rotate-1";

function Ticket({
  kind,
  ticket: { genre, tint, ...ids },
  portraits,
  isExtra,
}: Props & { ticket: GenreTicket; isExtra?: boolean }) {
  return (
    <li
      data-tint={tint}
      data-more={isExtra || undefined}
      className={isExtra ? "max-sm:not-group-data-open/wall:hidden" : undefined}
    >
      <Link
        href={searchHref({ genre }, kind)}
        className="group block rounded-lg paper-shadow"
      >
        <span
          className={`genre-ticket relative block overflow-hidden rounded-lg bg-(--tint) ${HEIGHT} ${LIFT}`}
        >
          <GenreScene tint={tint} />
          <span className="absolute top-[70%] left-2 w-3/5 border-t-2 border-dashed border-ink/35" />
          <Suspense>
            <Portrait id={ids[kind]} portraits={portraits} />
          </Suspense>
          <span className="absolute inset-x-0 bottom-0 flex h-[30%] items-center pl-2.5 font-display text-sm leading-none font-bold text-ink [text-shadow:0_0_2px_var(--tint),0_0_4px_var(--tint)] sm:pl-3 sm:text-[1.0625rem]">
            {genre}
          </span>
        </span>
      </Link>
    </li>
  );
}

async function Portrait({
  id,
  portraits,
}: Pick<Props, "portraits"> & { id: number }) {
  const src = (await portraits)?.[id];
  if (!src) return null;
  return (
    // The lower edge leaves room for the longest names. On the smallest phones
    // they touch it, so they glow a little.
    <span className="absolute inset-y-0 right-0 w-[38%] sm:w-[42%] [clip-path:polygon(24%_0,100%_0,100%_100%,0_100%)]">
      <Image
        src={src}
        alt=""
        fill
        sizes={smallCover("110px")}
        className="object-cover object-[50%_15%] transition-transform duration-300 group-hover:scale-105"
      />
    </span>
  );
}

/** Leads to the full list, where all the filters are. */
function EverythingTicket({ kind }: { kind: MediaKind }) {
  return (
    <li className="col-span-2 group-data-open/wall:max-sm:col-span-1 sm:col-span-1 md:col-span-3">
      <Link
        href={searchHref({}, kind)}
        className="group block rounded-lg paper-shadow"
      >
        <span
          className={`genre-ticket relative flex items-center overflow-hidden rounded-lg bg-town text-white dark:bg-panel ${HEIGHT} ${LIFT}`}
        >
          <svg
            aria-hidden
            viewBox="700 60 740 150"
            preserveAspectRatio="xMaxYMax slice"
            className="absolute inset-0 size-full"
          >
            <path d={FAR_HOUSES} className="fill-white/8" />
            <path d={NEAR_HOUSES} className="fill-ink/50" />
            <path
              className="fill-sun"
              d="M1218 188h12v13h-12zM1352 158h13v14h-13z"
            />
          </svg>
          <span className="relative pr-3 pl-5">
            <span className="block font-display text-lg leading-tight font-bold sm:text-xl md:text-2xl">
              All {kind} and filters
            </span>
            <span className="mt-1 hidden text-sm md:block">
              {kind === "anime"
                ? "By season, year, format, status and score"
                : "By year, format, status and score"}
            </span>
          </span>
        </span>
      </Link>
    </li>
  );
}
