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

/**
 * For lists from AniList, which can't say how many pages it has: its number is
 * far too high. Only on the last page do we know.
 */
export function PageNumber({
  page,
  isLast,
}: {
  page: number;
  isLast: boolean;
}) {
  return (
    <span className="text-muted">
      Page {page}
      {isLast && ` of ${page}`}
    </span>
  );
}
