import Image from "next/image";
import Link from "next/link";
import { displayTitle } from "@/lib/format";
import type { Cover, Title } from "@/lib/types";

type Props = {
  id: number;
  title: Title;
  coverImage: Cover;
  meta?: string;
};

export function AnimeCard({ id, title, coverImage, meta }: Props) {
  return (
    <Link href={`/anime/${id}`} className="group block">
      <div
        className="relative aspect-[2/3] overflow-hidden rounded-md bg-panel"
        style={{ backgroundColor: coverImage.color ?? undefined }}
      >
        {coverImage.extraLarge && (
          <Image
            src={coverImage.extraLarge}
            alt=""
            fill
            sizes="(min-width: 1024px) 200px, (min-width: 640px) 25vw, 45vw"
            className="object-cover transition-opacity group-hover:opacity-80"
          />
        )}
      </div>
      <h3 className="mt-2 line-clamp-2 text-sm font-semibold group-hover:text-accent">
        {displayTitle(title)}
      </h3>
      {meta && <p className="mt-0.5 text-sm text-muted">{meta}</p>}
    </Link>
  );
}

export const CARD_GRID =
  "grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-4 lg:grid-cols-6";
