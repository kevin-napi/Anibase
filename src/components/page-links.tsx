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
};

const NEIGHBOR =
  "group flex min-w-0 flex-1 items-center gap-2 px-3 font-semibold hover:bg-ink/12 focus-visible:-outline-offset-4! focus-visible:outline-ink! sm:px-4";
const STOP =
  "grid h-6 min-w-6 place-items-center rounded-full bg-white px-1.5 text-xs font-bold";

/**
 * A station's sign: the page people are at, with the ones before and after it
 * along the line. The train leans to where they point.
 */
export function PageSign({
  page,
  lastPage,
  previous,
  next,
  previousName = "Previous",
  nextName = "Next",
  label = "Pages",
}: SignProps) {
  if (!previous && !next) return null;
  return (
    <nav
      aria-label={label}
      className="group/sign mx-auto flex max-w-sm flex-col items-stretch"
    >
      <div className="overflow-hidden rounded-lg bg-panel paper-shadow">
        <p className="py-2.5 text-center leading-none">
          <span className="text-sm text-muted">Page</span>{" "}
          <span className="font-display text-3xl font-extrabold">{page}</span>
          {lastPage && (
            <span className="text-sm text-muted"> of {lastPage}</span>
          )}
        </p>
        <div className="flex h-12 bg-line text-ink">
          <div className={`flex flex-1 ${previous ? "bg-accent" : ""}`}>
            {previous && (
              <Link href={previous} data-way="back" className={NEIGHBOR}>
                <Arrow className="rotate-180 group-hover:-translate-x-1" />
                <span className={STOP}>
                  <span className="sr-only">Page </span>
                  {page - 1}
                </span>{" "}
                {previousName}
              </Link>
            )}
          </div>
          <div
            aria-hidden
            className={`grid w-10 place-items-center sm:w-14 bg-linear-to-r from-50% to-50% ${previous ? "from-accent" : "from-line"} ${next ? "to-accent" : "to-line"}`}
          >
            <Train />
          </div>
          <div className={`flex flex-1 ${next ? "bg-accent" : ""}`}>
            {next && (
              <Link
                href={next}
                data-way="on"
                className={`${NEIGHBOR} justify-end`}
              >
                {nextName}{" "}
                <span className={STOP}>
                  <span className="sr-only">page </span>
                  {page + 1}
                </span>
                <Arrow className="group-hover:translate-x-1" />
              </Link>
            )}
          </div>
        </div>
      </div>
      <div aria-hidden className="flex justify-around px-10">
        <span className="h-6 w-1.5 bg-town dark:bg-line" />
        <span className="h-6 w-1.5 bg-town dark:bg-line" />
      </div>
    </nav>
  );
}

function Arrow({ className }: { className: string }) {
  return (
    <svg
      viewBox="0 0 12 12"
      aria-hidden
      className={`size-3.5 shrink-0 max-[23rem]:hidden fill-none stroke-current stroke-2 transition-transform ${className}`}
    >
      <path
        d="M1 6h9M6 2l4 4-4 4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** From the front, waiting at the platform. */
function Train() {
  return (
    <svg
      viewBox="0 0 40 40"
      className="size-9 transition-transform duration-300 group-has-[[data-way=back]:hover]/sign:-translate-x-1.5 group-has-[[data-way=back]:hover]/sign:-rotate-8 group-has-[[data-way=on]:hover]/sign:translate-x-1.5 group-has-[[data-way=on]:hover]/sign:rotate-8"
    >
      <path
        d="M12 34l-4 5M28 34l4 5"
        stroke="#0f2f47"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <rect
        x="6"
        y="3"
        width="28"
        height="32"
        rx="8"
        fill="#fff"
        stroke="#0f2f47"
        strokeWidth="3"
      />
      <path d="M10 13q0-4 4-4h12q4 0 4 4v7H10z" fill="#1f5f8a" />
      <path d="M7.500 24h25v4h-25z" fill="#ffd44f" />
      <circle cx="13" cy="31" r="1.800" fill="#0f2f47" />
      <circle cx="27" cy="31" r="1.800" fill="#0f2f47" />
    </svg>
  );
}
