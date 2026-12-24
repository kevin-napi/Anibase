import { GENRES, searchHref } from "@/lib/search";
import type { MediaKind } from "@/lib/types";
import Link from "./quiet-link";

type Props = { genres: string[]; kind?: MediaKind; limit?: number };

/** Links to each genre, in the accent color of the anime around them. */
export function GenrePills({ genres, kind, limit }: Props) {
  const known = GENRES.filter((genre) => genres.includes(genre));
  if (known.length === 0) return null;
  return (
    <ul className="flex flex-wrap gap-1.5">
      {known.slice(0, limit).map((genre) => (
        <li key={genre}>
          <Link
            href={searchHref({ genre }, kind)}
            className="block rounded-full bg-accent px-2.5 py-0.5 text-xs font-semibold text-ink transition-colors hover:bg-fg hover:text-page"
          >
            {genre}
          </Link>
        </li>
      ))}
    </ul>
  );
}
