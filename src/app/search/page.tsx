import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense, type ReactNode } from "react";
import { AnimeCard, CARD_GRID } from "@/components/anime-card";
import { searchAnime, type SearchResults } from "@/lib/anilist";
import { humanize, scoreSummary } from "@/lib/format";
import {
  FIRST_YEAR,
  FORMATS,
  GENRES,
  SEASONS,
  SORTS,
  STATUSES,
  parseFilters,
  searchHref,
  type SearchFilters,
} from "@/lib/search";

export const metadata: Metadata = {
  title: "Search",
  // Every filter combination is a URL; keep crawlers from spending our
  // AniList rate limit on them.
  robots: { index: false, follow: false },
};

const SORT_LABELS: Record<SearchFilters["sort"], string> = {
  popular: "Most popular",
  score: "Highest score",
  trending: "Trending",
  newest: "Newest",
};

export default function SearchPage({ searchParams }: PageProps<"/search">) {
  return (
    <div className="mx-auto max-w-7xl px-4 pt-10 sm:px-6">
      <h1 className="font-display text-4xl font-extrabold">Search anime</h1>
      <Suspense fallback={<ResultsSkeleton />}>
        <Search searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Search({
  searchParams,
}: Pick<PageProps<"/search">, "searchParams">) {
  const filters = parseFilters(await searchParams);
  await connection();
  const key = searchHref(filters);
  return (
    <>
      {/* Keyed so the fields reset when a link changes the filters. */}
      <Filters key={key} filters={filters} />
      <Suspense key={`results ${key}`} fallback={<ResultsSkeleton />}>
        <Results filters={filters} />
      </Suspense>
    </>
  );
}

function Filters({ filters }: { filters: SearchFilters }) {
  const lastYear = new Date().getUTCFullYear() + 2;
  const years = Array.from({ length: lastYear - FIRST_YEAR + 1 }, (_, i) =>
    String(lastYear - i),
  );
  return (
    <Form action="/search" className="mt-6">
      <div className="flex gap-3">
        <input
          type="search"
          name="q"
          defaultValue={filters.q}
          maxLength={100}
          aria-label="Title"
          placeholder="Search by title"
          className="min-w-0 flex-1 rounded-md border border-line bg-panel px-4 py-2.5 placeholder:text-muted"
        />
        <button className="rounded-md bg-accent px-5 py-2.5 font-semibold text-ink hover:bg-paper">
          Search
        </button>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <Select name="genre" label="Genre" value={filters.genre}>
          {options(GENRES, (genre) => genre)}
        </Select>
        <Select name="season" label="Season" value={filters.season}>
          {options(SEASONS, humanize)}
        </Select>
        <Select name="year" label="Year" value={filters.year?.toString()}>
          {options(years, (year) => year)}
        </Select>
        <Select name="format" label="Format" value={filters.format}>
          {options(FORMATS, humanize)}
        </Select>
        <Select name="status" label="Status" value={filters.status}>
          {options(STATUSES, humanize)}
        </Select>
        <Select name="sort" label="Sort by" value={filters.sort} required>
          {options(SORTS, (sort) => SORT_LABELS[sort])}
        </Select>
      </div>
      {searchHref({ ...filters, page: 1 }) !== "/search" && (
        <Link
          href="/search"
          className="mt-4 inline-block text-sm underline hover:text-accent"
        >
          Clear all filters
        </Link>
      )}
    </Form>
  );
}

function options<T extends string>(
  values: readonly T[],
  label: (value: T) => string,
) {
  return values.map((value) => (
    <option key={value} value={value}>
      {label(value)}
    </option>
  ));
}

function Select({
  name,
  label,
  value,
  required = false,
  children,
}: {
  name: string;
  label: string;
  value?: string;
  required?: boolean;
  children: ReactNode;
}) {
  return (
    <label className="text-sm text-muted">
      {label}
      <select
        name={name}
        defaultValue={value ?? ""}
        className="mt-1 block w-full rounded-md border border-line bg-panel px-3 py-2 text-base text-paper"
      >
        {!required && <option value="">Any</option>}
        {children}
      </select>
    </label>
  );
}

async function Results({ filters }: { filters: SearchFilters }) {
  let results: SearchResults;
  try {
    results = await searchAnime(filters);
  } catch (error) {
    console.error(error);
    return (
      <p className="mt-10">
        Search isn&apos;t responding right now. Wait a minute, then try again.
      </p>
    );
  }

  const { anime, hasNextPage } = results;
  return (
    <section aria-label="Results" className="mt-10">
      {anime.length === 0 ? (
        <p>
          No anime match this search. Check the spelling or remove a filter.
        </p>
      ) : (
        <div className={CARD_GRID}>
          {anime.map((item) => (
            <AnimeCard
              key={item.id}
              id={item.id}
              title={item.title}
              coverImage={item.coverImage}
              meta={[item.seasonYear, scoreSummary(item)]
                .filter(Boolean)
                .join(", ")}
            />
          ))}
        </div>
      )}
      {(filters.page > 1 || hasNextPage) && (
        <nav
          aria-label="Pages"
          className="mt-10 flex items-center justify-center gap-6"
        >
          {filters.page > 1 && (
            <PageLink filters={filters} page={filters.page - 1}>
              Previous
            </PageLink>
          )}
          <span className="text-muted">Page {filters.page}</span>
          {hasNextPage && (
            <PageLink filters={filters} page={filters.page + 1}>
              Next
            </PageLink>
          )}
        </nav>
      )}
    </section>
  );
}

function PageLink({
  filters,
  page,
  children,
}: {
  filters: SearchFilters;
  page: number;
  children: ReactNode;
}) {
  return (
    <Link
      href={searchHref({ ...filters, page })}
      className="rounded-md border border-line px-4 py-2 font-semibold hover:border-accent hover:text-accent"
    >
      {children}
    </Link>
  );
}

function ResultsSkeleton() {
  return (
    <div role="status" className={`mt-10 animate-pulse ${CARD_GRID}`}>
      <span className="sr-only">Loading results</span>
      {Array.from({ length: 12 }, (_, i) => (
        <div key={i} className="aspect-[2/3] rounded-md bg-panel" />
      ))}
    </div>
  );
}
