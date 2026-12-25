import Image from "next/image";
import type { ReactNode } from "react";
import { accentStyle } from "@/lib/accent";
import { displayTitle } from "@/lib/format";
import type { Cover, MediaKind, Title } from "@/lib/types";
import { GenrePills } from "./genre-pills";
import Link from "./quiet-link";

type Props = {
  anime: { id: number; title: Title; coverImage: Cover; genres?: string[] };
  kind?: MediaKind;
  meta?: ReactNode;
};

export function AnimeCard({ anime, kind = "anime", meta }: Props) {
  const { id, title, coverImage, genres = [] } = anime;
  return (
    <div style={accentStyle(coverImage.color)}>
      <Link href={`/${kind}/${id}`} className="group block">
        <div
          className="relative aspect-[2/3] overflow-hidden rounded-lg bg-panel shadow-[0_3px_0_var(--color-line)] transition duration-300 group-hover:-translate-y-1 group-hover:-rotate-1 group-hover:shadow-[0_7px_0_var(--color-accent)]"
          style={{ backgroundColor: coverImage.color ?? undefined }}
        >
          {coverImage.extraLarge && (
            <Image
              src={coverImage.extraLarge}
              alt=""
              fill
              sizes="(min-width: 1024px) 200px, (min-width: 640px) 25vw, 45vw"
              className="object-cover"
            />
          )}
        </div>
        <h3 className="mt-2 line-clamp-2 text-sm font-semibold group-hover:text-accent-ink">
          {displayTitle(title)}
        </h3>
        {meta && <p className="mt-0.5 text-sm text-muted">{meta}</p>}
      </Link>
      <div className="mt-2">
        <GenrePills kind={kind} genres={genres} limit={2} />
      </div>
    </div>
  );
}

export const CARD_GRID =
  "grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-4 lg:grid-cols-6";
