import Image from "next/image";
import Link from "next/link";
import { accentStyle } from "@/lib/accent";
import { displayTitle, humanize } from "@/lib/format";
import type { ListStatus } from "@/lib/list";
import { STATUS_LABELS } from "@/lib/list";
import { countdown, dateStub, type UpcomingAnime } from "@/lib/upcoming";
import { PLAN_LOOK } from "./plan-look";
import { PlanButton } from "./plan-button";
import { CutImage } from "./ticket";

const credits = ({ studio, format }: UpcomingAnime) =>
  [studio, format && humanize(format)].filter(Boolean).join(", ");

function DateLines({ anime, small }: { anime: UpcomingAnime; small?: true }) {
  const [top, main] = dateStub(anime.startDate);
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

/** Whose list the ticket is about: undefined when nobody can have one. */
export type Viewer = { status: ListStatus | null } | "signed out" | undefined;

type TallProps = { anime: UpcomingAnime; viewer: Viewer; now: number };

/** One of the big three of a season, with a stub that tears off when planned. */
export function TallTicket({ anime, viewer, now }: TallProps) {
  const { coverImage } = anime;
  const title = displayTitle(anime.title);
  const wait = countdown(anime.startDate, now);
  const status = typeof viewer === "object" ? viewer.status : null;
  return (
    <article
      style={accentStyle(coverImage.color)}
      className="ticket-tall paper-shadow group relative flex h-full flex-col"
    >
      <div
        className="ticket-body relative h-72 overflow-hidden rounded-t-lg bg-panel sm:h-85"
        style={{ backgroundColor: coverImage.color ?? undefined }}
      >
        {coverImage.extraLarge && (
          <Image
            src={coverImage.extraLarge}
            alt=""
            fill
            sizes="(min-width: 1024px) 400px, 80vw"
            className="object-cover object-[50%_22%] transition-transform duration-500 group-hover:scale-105"
          />
        )}
        {wait && (
          <p className="absolute top-3 right-3 rounded-full bg-sun px-3 py-1 text-sm font-bold text-ink">
            {wait}
          </p>
        )}
        <div className="absolute inset-x-0 bottom-0 bg-linear-to-t from-[#06111d] from-20% via-[#06111d]/80 via-60% to-transparent px-4 pt-20 pb-4 text-white">
          <h3 className="line-clamp-2 font-display text-xl leading-tight font-extrabold">
            <Link
              href={`/anime/${anime.id}`}
              className="after:absolute after:inset-0"
            >
              {title}
            </Link>
          </h3>
          <p className="mt-1 truncate text-sm">{credits(anime)}</p>
        </div>
      </div>
      <div
        className={`ticket-stub flex min-h-18 flex-1 origin-top-left items-center justify-between gap-2 rounded-b-lg border-t-2 border-dashed border-ink/35 bg-accent py-2 pr-2 pl-4 text-ink transition duration-300 ${status ? "translate-x-1 translate-y-2 rotate-2" : ""}`}
      >
        <DateLines anime={anime} />
        {viewer === "signed out" && (
          <Link
            href="/sign-in?next=/upcoming"
            aria-label={`Sign in to plan to watch ${title}`}
            className={PLAN_LOOK}
          >
            + Plan to watch
          </Link>
        )}
        {typeof viewer === "object" &&
          (status && status !== "planning" ? (
            <span className="px-2 text-sm font-bold">
              {STATUS_LABELS.anime[status]}
            </span>
          ) : (
            <PlanButton
              mediaId={anime.id}
              title={title}
              isPlanned={status === "planning"}
            />
          ))}
      </div>
    </article>
  );
}

/** A small ticket with the date on its stub. */
export function RowTicket({
  anime,
  note = credits(anime),
}: {
  anime: UpcomingAnime;
  note?: string;
}) {
  const { coverImage } = anime;
  return (
    <article
      style={accentStyle(coverImage.color)}
      className="ticket-wide paper-shadow group relative flex h-21"
    >
      <div className="ticket-body flex min-w-0 flex-1 overflow-hidden rounded-l-lg bg-panel">
        <CutImage
          src={coverImage.extraLarge}
          color={coverImage.color}
          sizes="72px"
          className="w-18"
        />
        <div className="min-w-0 self-center pr-3 pl-2">
          <h3 className="line-clamp-2 leading-tight font-semibold group-hover:text-accent-ink">
            <Link
              href={`/anime/${anime.id}`}
              className="after:absolute after:inset-0"
            >
              {displayTitle(anime.title)}
            </Link>
          </h3>
          <p className="mt-0.5 truncate text-sm text-muted">{note}</p>
        </div>
      </div>
      <div className="ticket-stub flex w-19 shrink-0 origin-bottom-left items-center justify-center rounded-r-lg border-l-2 border-dashed border-ink/35 bg-accent text-center text-ink transition-transform duration-300 group-hover:rotate-3">
        <DateLines anime={anime} small />
      </div>
    </article>
  );
}
