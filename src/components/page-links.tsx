import Link from "next/link";
import { pageNumbers } from "@/lib/list-view";

type Props = {
  page: number;
  lastPage: number;
  href: (page: number) => string;
  /** Tells several of these on one page apart. */
  label?: string;
};

/** Numbered links to the pages of something long. */
export function PageLinks({ page, lastPage, href, label = "Pages" }: Props) {
  if (lastPage <= 1) return null;
  const numbers = pageNumbers(page, lastPage);
  return (
    <nav aria-label={label}>
      <ul className="flex flex-wrap items-center justify-center gap-2">
        {numbers.map((number, index) => (
          <li key={number} className="flex items-center gap-2">
            {index > 0 && number - numbers[index - 1] > 1 && (
              <span className="text-muted">…</span>
            )}
            <Link
              href={href(number)}
              aria-label={`Page ${number}`}
              aria-current={number === page ? "page" : undefined}
              className="block min-w-10 rounded-md border border-line px-3 py-2 text-center font-semibold hover:border-accent hover:text-accent-ink aria-[current]:border-accent aria-[current]:bg-accent aria-[current]:text-ink"
            >
              {number}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

type SignProps = {
  page: number;
  /** If anyone knows: AniList's own number is far too high. */
  lastPage?: number;
  /** Where the neighbors are. Left out at the end of the line. */
  previous?: string | false;
  next?: string | false;
  previousName?: string;
  nextName?: string;
  /** Tells several of these on one page apart. */
  label?: string;
  className?: string;
};

/**
 * A stretch of track with the page people are at as a stop on it. The track
 * lights up toward the page they point at.
 */
export function PageSign({
  page,
  lastPage,
  previous,
  next,
  previousName = "Previous",
  nextName = "Next",
  label = "Pages",
  className = "",
}: SignProps) {
  if (!previous && !next) return null;
  return (
    <nav
      aria-label={label}
      // Below each other where large text leaves no room for a track.
      className={`grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center max-[18rem]:grid-cols-1 max-[18rem]:justify-items-center ${className}`}
    >
      <div className="flex justify-end">
        {previous && (
          <Link href={previous} className={NEIGHBOR}>
            {previousName}
            <span aria-hidden className={`${TRACK} origin-right`} />
          </Link>
        )}
      </div>
      <p className="grid h-8 min-w-8 place-items-center rounded-full border-3 border-accent px-2 text-sm font-bold whitespace-nowrap">
        <span>
          <span className="sr-only">Page </span>
          {page}
          {lastPage && (
            <span className="font-normal text-muted"> of {lastPage}</span>
          )}
        </span>
      </p>
      <div className="flex">
        {next && (
          <Link href={next} className={NEIGHBOR}>
            <span aria-hidden className={`${TRACK} origin-left`} />
            {nextName}
          </Link>
        )}
      </div>
    </nav>
  );
}

const NEIGHBOR =
  "group flex min-h-11 min-w-0 items-center gap-2 sm:gap-3 font-semibold hover:text-accent-ink";
const TRACK =
  "relative h-[3px] w-10 max-[18rem]:hidden bg-line after:absolute after:inset-0 after:origin-[inherit] after:scale-x-0 after:bg-accent after:transition-transform group-hover:after:scale-x-100 group-focus-visible:after:scale-x-100 sm:w-16";
