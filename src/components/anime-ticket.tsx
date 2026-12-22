import Image from "next/image";
import Link from "next/link";
import { accentStyle } from "@/lib/accent";
import { displayTitle, plainDescription } from "@/lib/format";
import { sourceCredit, type Stub } from "@/lib/ticket";
import type { AnimePreview } from "@/lib/types";
import { GenrePills } from "./genre-pills";

type Props = { anime: AnimePreview; stub: Stub };

/** A wide card shaped like a ticket, with a stub in the show's own color. */
export function AnimeTicket({ anime, stub }: Props) {
  const { coverImage, source, studios } = anime;
  const credits = [studios.nodes[0]?.name, sourceCredit(source)]
    .filter(Boolean)
    .join(", ");

  return (
    <article
      style={accentStyle(coverImage.color)}
      className="group relative flex flex-col sm:h-56 sm:flex-row"
    >
      <div className="flex min-w-0 flex-1 overflow-hidden rounded-t-lg bg-panel sm:rounded-l-lg sm:rounded-tr-none">
        <div
          className="relative w-28 shrink-0 bg-line [clip-path:polygon(0_0,100%_0,84%_100%,0_100%)] sm:w-40"
          style={{ backgroundColor: coverImage.color ?? undefined }}
        >
          {coverImage.extraLarge && (
            <Image
              src={coverImage.extraLarge}
              alt=""
              fill
              sizes="160px"
              className="object-cover transition-transform duration-300 group-hover:scale-105"
            />
          )}
        </div>
        <div className="flex min-w-0 flex-1 flex-col py-4 pr-4 pl-2">
          <h3 className="line-clamp-2 font-display text-lg leading-tight font-bold group-hover:text-accent">
            {/* Stretched over the whole ticket; genre links sit above it. */}
            <Link
              href={`/anime/${anime.id}`}
              className="after:absolute after:inset-0"
            >
              {displayTitle(anime.title)}
            </Link>
          </h3>
          {credits && (
            <p className="mt-1 truncate text-sm text-muted">{credits}</p>
          )}
          <p className="mt-2 mb-3 line-clamp-3 text-sm">
            {plainDescription(anime.description) || "No synopsis yet."}
          </p>
          <div className="relative z-10 mt-auto self-start">
            <GenrePills genres={anime.genres} limit={2} />
          </div>
        </div>
      </div>

      <div className="pointer-events-none relative flex shrink-0 origin-top-left items-baseline justify-center gap-2 rounded-b-lg border-t-2 border-dashed border-ink bg-accent px-3 py-2 text-ink transition-transform duration-300 group-hover:rotate-1 sm:w-32 sm:origin-bottom-left sm:flex-col sm:items-center sm:gap-0 sm:rounded-r-lg sm:rounded-bl-none sm:border-t-0 sm:border-l-2 sm:group-hover:rotate-3">
        <span className="text-sm font-semibold">{stub.top}</span>
        <span className="font-display text-2xl leading-none font-extrabold sm:my-1 sm:text-5xl">
          {stub.main}
        </span>
        <span className="text-sm font-semibold">{stub.bottom}</span>
        {/* The two notches punched where the stub tears off. */}
        <span className="absolute -top-2 -left-2 size-4 rounded-full bg-ink" />
        <span className="absolute -top-2 -right-2 size-4 rounded-full bg-ink sm:top-auto sm:right-auto sm:-bottom-2 sm:-left-2" />
      </div>
    </article>
  );
}
