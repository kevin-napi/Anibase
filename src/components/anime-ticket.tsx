import { accentStyle } from "@/lib/accent";
import { displayTitle, plainDescription } from "@/lib/format";
import { nextDate, sourceName } from "@/lib/ticket";
import { smallCover } from "@/lib/image-sizes";
import type { AnimePreview } from "@/lib/types";
import { AirDate } from "./air-date";
import { GenrePills } from "./genre-pills";
import { CutImage } from "./ticket";
import Link from "./quiet-link";

type Props = {
  anime: AnimePreview;
  /** Its place among the season's most popular; 0 when it's too far down. */
  rank: number;
  /** Such as "Fall 2026". */
  season: string;
};

/** A ticket with a show's rank on a ribbon and its next date on the stub. */
export function AnimeTicket({ anime, rank, season }: Props) {
  const { coverImage, studios } = anime;
  const studio = studios.nodes[0]?.name;
  const source = sourceName(anime.source);
  const { label, day } = nextDate(anime);

  return (
    <article
      style={accentStyle(coverImage.color)}
      className="group ticket-tall relative flex h-full flex-col paper-shadow"
    >
      <div className="ticket-body flex min-h-53 min-w-0 flex-1 overflow-hidden rounded-t-lg bg-panel">
        <CutImage
          src={coverImage.extraLarge}
          color={coverImage.color}
          sizes={smallCover("128px")}
          className="w-28 sm:w-32"
        />
        <div className="flex min-w-0 flex-1 flex-col pt-3 pr-3 pb-3 pl-1.5">
          <div>
            {rank > 0 && (
              <p
                title={`Popularity among the anime of ${season}, on AniList`}
                className="relative z-10 float-right -mt-3 ml-2 bg-sun px-2 pt-1.5 pb-3 text-center text-[0.6875rem] leading-tight font-semibold text-ink [clip-path:polygon(0_0,100%_0,100%_100%,50%_82%,0_100%)]"
              >
                <span className="sr-only">Popularity </span>
                <span className="block font-display text-xl leading-none font-extrabold">
                  #{rank}
                </span>{" "}
                {season}
              </p>
            )}
            <h3 className="line-clamp-2 font-display text-[1.0625rem] leading-tight font-bold text-balance group-hover:text-accent-ink">
              {/* Stretched over the whole ticket; genre links sit above it. */}
              <Link
                href={`/anime/${anime.id}`}
                className="after:absolute after:inset-0"
              >
                {displayTitle(anime.title)}
              </Link>
            </h3>
            {(studio || source) && (
              <p className="mt-1 flex gap-1 overflow-hidden text-[0.8125rem] text-muted">
                {studio && <span className="truncate">{studio}</span>}
                {studio && source && <span aria-hidden>·</span>}
                {source && <span className="shrink-0">{source}</span>}
              </p>
            )}
          </div>
          <p className="mt-2 mb-2.5 line-clamp-4 text-sm leading-snug">
            {plainDescription(anime.description) || "No synopsis yet."}
          </p>
          <div className="relative z-10 mt-auto self-start">
            <GenrePills genres={anime.genres} limit={2} />
          </div>
        </div>
      </div>
      <p className="ticket-stub pointer-events-none flex origin-top-left items-center justify-between gap-3 rounded-b-lg border-t-2 border-dashed border-ink/35 bg-accent px-4 py-2 text-sm font-semibold text-ink transition-transform duration-300 group-hover:rotate-1">
        {label}{" "}
        <span className="font-display text-[1.0625rem] font-extrabold whitespace-nowrap">
          {typeof day === "number" ? <AirDate airingAt={day} /> : day}
        </span>
      </p>
    </article>
  );
}
