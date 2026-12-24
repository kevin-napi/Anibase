import { accentStyle } from "@/lib/accent";
import { displayTitle, plainDescription } from "@/lib/format";
import { sourceCredit, type Stub } from "@/lib/ticket";
import { smallCover } from "@/lib/image-sizes";
import type { AnimePreview } from "@/lib/types";
import { GenrePills } from "./genre-pills";
import { CutImage, TICKET, TicketBody, TicketStub } from "./ticket";
import Link from "./quiet-link";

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
      className={`group ${TICKET} sm:h-56`}
    >
      <TicketBody>
        <CutImage
          src={coverImage.extraLarge}
          color={coverImage.color}
          sizes={smallCover("(min-width: 640px) 160px, 112px")}
          className="w-28 sm:w-40"
        />
        <div className="flex min-w-0 flex-1 flex-col py-4 pr-4 pl-2">
          <h3 className="line-clamp-2 font-display text-lg leading-tight font-bold group-hover:text-accent-ink">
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
      </TicketBody>
      <TicketStub stub={stub} />
    </article>
  );
}
