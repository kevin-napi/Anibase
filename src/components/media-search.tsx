import { setTimeout } from "node:timers/promises";
import Form from "next/form";
import Link from "next/link";
import { unstable_rethrow } from "next/navigation";
import { connection } from "next/server";
import { Suspense, type ReactNode } from "react";
import { AnimeCard, CARD_GRID } from "@/components/anime-card";
import { getOtherThemes, searchMedia, type SearchResults } from "@/lib/anilist";
import { humanize, scoreSummary } from "@/lib/format";
import {
  FIRST_YEAR,
  FORMATS,
  GENRES,
  MANGA_FORMATS,
  SEASONS,
  SORTS,
  STATUSES,
  parseFilters,
  searchHref,
  type SearchFilters,
} from "@/lib/search";
import {
  findFilter,
  THEME_LINES,
  type Theme,
  type ThemeFilter,
} from "@/lib/themes";
import type { MediaKind } from "@/lib/types";
import { PageSign } from "./page-links";

const SORT_LABELS: Record<SearchFilters["sort"], string> = {
  popular: "Most popular",
  score: "Highest score",
  trending: "Trending",
  newest: "Newest",
};

type Props = {
  kind: MediaKind;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

/** The search page for anime or for manga. */
export function MediaSearch({ kind, searchParams }: Props) {
  return (
    <div className="mx-auto max-w-7xl px-4 pt-10 sm:px-6">
      <h1 className="font-display text-4xl font-extrabold">Search {kind}</h1>
      <Suspense fallback={<ResultsSkeleton />}>
        <Search kind={kind} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

const PATIENCE = 1500;

/** AniList's tags that aren't themes of ours, or null if it doesn't answer. */
async function loadOthers(): Promise<Theme[] | null> {
  try {
    return await getOtherThemes();
  } catch (error) {
    unstable_rethrow(error);
    console.error(error);
    return null;
  }
}

async function Search({ kind, searchParams }: Props) {
  const filters = parseFilters(await searchParams, kind);
  await connection();
  const loading = loadOthers();
  // The form only waits long for them when it needs one.
  const others =
    filters.theme && !findFilter(filters.theme, [])
      ? await loading
      : await Promise.race([loading, setTimeout(PATIENCE, null)]);
  const theme = filters.theme ? findFilter(filters.theme, others ?? []) : null;
  // Without AniList's answer, it may well exist.
  if (!theme && others) filters.theme = undefined;
  const key = searchHref(filters, kind);
  return (
    <>
      {/* Keyed so the fields reset when a link changes the filters. */}
      <Filters key={key} kind={kind} filters={filters} others={others ?? []} />
      <Suspense key={`results ${key}`} fallback={<ResultsSkeleton />}>
        <Results kind={kind} filters={filters} theme={theme} />
      </Suspense>
    </>
  );
}

type FilterProps = { kind: MediaKind; filters: SearchFilters };

function Filters({ kind, filters, others }: FilterProps & { others: Theme[] }) {
  const isAnime = kind === "anime";
  const lastYear = new Date().getUTCFullYear() + 2;
  const years = Array.from({ length: lastYear - FIRST_YEAR + 1 }, (_, i) =>
    String(lastYear - i),
  );
  return (
    <Form action={searchHref({}, kind)} className="mt-6">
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
        <button className="rounded-md bg-accent px-5 py-2.5 font-semibold text-ink hover:bg-fg hover:text-page">
          Search
        </button>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-7">
        <Select name="genre" label="Genre" value={filters.genre}>
          {options(GENRES, (genre) => genre)}
        </Select>
        <Select name="theme" label="Theme" value={filters.theme}>
          {THEME_LINES.map(({ name, themes }) => (
            <optgroup key={name} label={name}>
              {themeOptions(themes)}
            </optgroup>
          ))}
          {/* So that searching again keeps it while AniList doesn't answer. */}
          {filters.theme && !findFilter(filters.theme, others) && (
            <option value={filters.theme}>
              {filters.theme.replaceAll("-", " ")}
            </option>
          )}
          {others.length > 0 && (
            <optgroup label="Everything else">
              {themeOptions(
                others.toSorted((a, b) => a.name.localeCompare(b.name)),
              )}
            </optgroup>
          )}
        </Select>
        {isAnime && (
          <Select name="season" label="Season" value={filters.season}>
            {options(SEASONS, humanize)}
          </Select>
        )}
        <Select name="year" label="Year" value={filters.year?.toString()}>
          {options(years, (year) => year)}
        </Select>
        <Select name="format" label="Format" value={filters.format}>
          {options(kind === "anime" ? FORMATS : MANGA_FORMATS, humanize)}
        </Select>
        <Select name="status" label="Status" value={filters.status}>
          {options(STATUSES, humanize)}
        </Select>
        <Select
          name="sort"
          label="Sort by"
          value={filters.sort}
          required
          className={
            isAnime ? "max-xl:col-span-2" : "sm:col-span-3 xl:col-span-2"
          }
        >
          {options(SORTS, (sort) => SORT_LABELS[sort])}
        </Select>
      </div>
      {searchHref({ ...filters, page: 1 }, kind) !== searchHref({}, kind) && (
        <Link
          href={searchHref({}, kind)}
          className="mt-4 inline-block text-sm underline hover:text-accent-ink"
        >
          Clear all filters
        </Link>
      )}
    </Form>
  );
}

const themeOptions = (themes: Theme[]) =>
  themes.map(({ slug, name }) => (
    <option key={slug} value={slug}>
      {name}
    </option>
  ));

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
  className = "",
  children,
}: {
  name: string;
  label: string;
  value?: string;
  required?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <label className={`text-sm text-muted ${className}`}>
      {label}
      <select
        name={name}
        defaultValue={value ?? ""}
        className="mt-1 block w-full rounded-md border border-line bg-panel px-3 py-2 text-base text-fg"
      >
        {!required && <option value="">Any</option>}
        {children}
      </select>
    </label>
  );
}

type ResultsProps = FilterProps & { theme: ThemeFilter | null };

async function Results({ kind, filters, theme }: ResultsProps) {
  let data: SearchResults;
  try {
    if (filters.theme && !theme) throw new Error("AniList returned no tags");
    data = await searchMedia(kind, filters, theme);
  } catch (error) {
    console.error(error);
    return (
      <p className="mt-10">
        Search isn&apos;t responding right now. Wait a minute, then try again.
      </p>
    );
  }

  const { results, hasNextPage } = data;
  return (
    <section aria-label="Results" className="mt-10">
      {results.length === 0 ? (
        <p>
          {filters.page > 1 || hasNextPage
            ? "There's nothing on this page."
            : `No ${kind} match this search. Check the spelling or remove a filter.`}
        </p>
      ) : (
        <div className={CARD_GRID}>
          {results.map((item) => (
            <AnimeCard
              key={item.id}
              anime={item}
              kind={kind}
              meta={[item.seasonYear, scoreSummary(item)]
                .filter(Boolean)
                .join(", ")}
            />
          ))}
        </div>
      )}
      <PageSign
        className="mt-10"
        page={filters.page}
        previous={
          filters.page > 1 &&
          searchHref({ ...filters, page: filters.page - 1 }, kind)
        }
        next={
          hasNextPage &&
          searchHref({ ...filters, page: filters.page + 1 }, kind)
        }
      />
    </section>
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
