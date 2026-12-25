import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { notFound, unstable_rethrow } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import {
  getOtherThemes,
  getTheme,
  MAX_THEME_PAGE,
  searchTheme,
} from "@/lib/anilist";
import { browseHref } from "@/lib/browse";
import { scoreSummary } from "@/lib/format";
import { MAX_QUERY, parseQuery, searchHref } from "@/lib/search";
import {
  findStop,
  MIN_FIT,
  MIN_TAG_FIT,
  THEME_LINES,
  themeHref,
  themesHref,
  type Theme,
  type ThemeLine,
  type ThemeStop,
} from "@/lib/themes";
import type { MediaKind } from "@/lib/types";
import { AnimeCard, CARD_GRID } from "./anime-card";
import { PageSign } from "./page-links";

const WIDTH = "mx-auto max-w-7xl px-4 pt-8 sm:px-6";
const LINK = "font-semibold underline hover:text-accent-ink";

/** All themes, as a map of train lines. */
export function ThemeMap({ kind }: { kind: MediaKind }) {
  return (
    <div className={WIDTH}>
      <Link href={browseHref(kind)} className={LINK}>
        Browse {kind}
      </Link>
      <h1 className="mt-3 font-display text-4xl font-extrabold">
        {kind === "anime" ? "Anime" : "Manga"} themes
      </h1>
      <p className="mt-2 text-lg">
        Seven lines, and a different kind of story at every stop.
      </p>
      <div className="mt-8 space-y-6">
        {THEME_LINES.map((line) => (
          <Line key={line.name} kind={kind} line={line} />
        ))}
      </div>
    </div>
  );
}

// From top to bottom on phones, from left to right on wider screens.
const LINE_COLUMNS: Record<number, string> = {
  4: "md:grid-cols-4",
  5: "md:grid-cols-5",
};

function Line({ kind, line }: { kind: MediaKind; line: ThemeLine }) {
  const { name, tint, themes } = line;
  return (
    <section
      aria-label={name}
      data-tint={tint}
      className="rounded-lg bg-panel p-5 shadow-[0_3px_0_var(--color-line)] sm:px-6"
    >
      <h2 className="font-display text-xl font-bold">{name}</h2>
      <ul className={`mt-4 grid ${LINE_COLUMNS[themes.length]}`}>
        {themes.map(({ slug, name, about }) => (
          <li
            key={slug}
            className="group relative pb-5 pl-9 last:pb-0 md:pt-9 md:pr-4 md:pb-0 md:pl-0"
          >
            <span
              aria-hidden
              className="absolute top-3 bottom-[-0.75rem] left-2 w-2 bg-(--tint) group-last:hidden md:top-2 md:right-0 md:bottom-auto md:left-3 md:block! md:h-2 md:w-auto md:group-last:right-auto md:group-last:w-0"
            />
            <span
              aria-hidden
              className="absolute top-0 left-0 size-6 rounded-full border-[6px] border-(--tint) bg-white transition-transform group-hover:scale-120"
            />
            <Link
              href={themeHref(kind, slug)}
              className="font-semibold underline decoration-transparent decoration-2 underline-offset-4 after:absolute after:inset-0 group-hover:decoration-current"
            >
              {name}
            </Link>
            <p className="text-sm text-muted">{about}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

type ThemeProps = {
  kind: MediaKind;
  params: Promise<{ theme: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

/** One of our stops, or another tag of AniList's. Null for neither. */
async function findTheme(slug: string) {
  const stop = findStop(slug);
  if (stop) return { theme: stop.theme, stop, fit: MIN_FIT };
  const theme = (await getOtherThemes()).find((it) => it.slug === slug);
  return theme ? { theme, stop: null, fit: MIN_TAG_FIT } : null;
}

export async function themeMetadata({
  kind,
  params,
}: Omit<ThemeProps, "searchParams">): Promise<Metadata> {
  // When AniList doesn't respond, the page says so.
  const found = await findTheme((await params).theme).catch((error) => {
    unstable_rethrow(error);
    return null;
  });
  if (!found) return { title: "Themes" };
  const { name, about } = found.theme;
  return {
    title: `${name} ${kind}`,
    description: [about, `The most popular ${kind} about this theme.`]
      .filter(Boolean)
      .join(". "),
  };
}

/** Everything that fits one theme. */
export function ThemePage(props: ThemeProps) {
  return (
    <div className={WIDTH}>
      <Link href={themesHref(props.kind)} className={LINK}>
        All {props.kind} themes
      </Link>
      <Suspense fallback={<div className="mt-3 h-60 rounded-lg bg-panel" />}>
        <ThemeStation {...props} />
      </Suspense>
    </div>
  );
}

function parsePage(value: string | string[] | undefined): number {
  const page = /^\d{1,4}$/.test(String(value)) ? Number(value) : 1;
  return page >= 1 && page <= MAX_THEME_PAGE ? page : 1;
}

async function ThemeStation({ kind, params, searchParams }: ThemeProps) {
  let found: Awaited<ReturnType<typeof findTheme>>;
  try {
    found = await findTheme((await params).theme);
  } catch (error) {
    unstable_rethrow(error);
    console.error(error);
    return <NoAnswer />;
  }
  if (!found) notFound();
  const { theme, stop, fit } = found;
  const query = await searchParams;
  const page = parsePage(query.page);
  const q = parseQuery(query.q);
  return (
    <>
      {stop ? (
        <StationSign kind={kind} stop={stop} />
      ) : (
        <TagSign kind={kind} theme={theme} />
      )}
      <Form
        // Starts over with what the address says on another page or search. The
        // results below need a different key.
        key={`search ${page} ${q}`}
        action={themeHref(kind, theme.slug)}
        role="search"
        aria-label={`${theme.name} ${kind}`}
        className="mt-6 flex gap-3"
      >
        <input
          type="search"
          name="q"
          defaultValue={q}
          maxLength={MAX_QUERY}
          autoComplete="off"
          aria-label={`Search ${theme.name} ${kind} by title`}
          placeholder={`Search ${theme.name} ${kind}`}
          className="min-w-0 flex-1 rounded-md border border-line bg-panel px-4 py-2.5 text-ellipsis placeholder:text-muted"
        />
        <button className="rounded-md bg-accent px-5 py-2.5 font-semibold text-ink hover:bg-fg hover:text-page">
          Search
        </button>
      </Form>
      <Suspense key={`${page} ${q}`} fallback={<CardsSkeleton />}>
        <Results kind={kind} theme={theme} fit={fit} page={page} q={q} />
      </Suspense>
    </>
  );
}

/** Like the signs on a platform in Japan: this stop, and those next to it. */
function StationSign({ kind, stop }: { kind: MediaKind; stop: ThemeStop }) {
  const { theme, line, previous, next } = stop;
  return (
    <header
      data-tint={line.tint}
      className="mt-3 overflow-hidden rounded-lg bg-panel text-center shadow-[0_3px_0_var(--color-line)]"
    >
      <div className="px-4 pt-6 pb-5">
        <h1 className="font-display text-4xl font-extrabold sm:text-5xl">
          {theme.name}
          <span className="sr-only"> {kind}</span>
        </h1>
        <p className="mt-2">{theme.about}</p>
      </div>
      <div aria-hidden className="relative h-4 bg-(--tint)">
        <span className="absolute top-1/2 left-1/2 size-7 -translate-1/2 rounded-full border-[6px] border-(--tint) bg-white" />
      </div>
      <nav
        aria-label={`Other stops: ${line.name}`}
        className="grid min-h-13 grid-cols-2 items-center px-4 py-3 font-semibold sm:px-6"
      >
        {previous ? (
          <Link
            href={themeHref(kind, previous.slug)}
            className="justify-self-start text-left hover:underline"
          >
            <span aria-hidden>← </span>
            {previous.name}
          </Link>
        ) : (
          <span />
        )}
        {next && (
          <Link
            href={themeHref(kind, next.slug)}
            className="justify-self-end text-right hover:underline"
          >
            {next.name}
            <span aria-hidden> →</span>
          </Link>
        )}
      </nav>
    </header>
  );
}

/** For what isn't on one of our lines. */
function TagSign({ kind, theme }: { kind: MediaKind; theme: Theme }) {
  return (
    <header className="mt-3 rounded-lg border-t-8 border-accent bg-panel px-4 py-6 text-center shadow-[0_3px_0_var(--color-line)]">
      <h1 className="font-display text-4xl font-extrabold sm:text-5xl">
        {theme.name}
        <span className="sr-only"> {kind}</span>
      </h1>
      <p className="mx-auto mt-2 max-w-prose">{theme.about}</p>
    </header>
  );
}

function NoAnswer() {
  return (
    <p className="mt-10">
      This list isn&apos;t loading right now: AniList, where our data comes
      from, didn&apos;t respond. Wait a minute, then reload the page.
    </p>
  );
}

type ResultsProps = {
  kind: MediaKind;
  theme: Theme;
  fit: number;
  page: number;
  /** Part of a title. Empty for everything with the theme. */
  q: string;
};

async function Results({ kind, theme, fit, page, q }: ResultsProps) {
  await connection();
  let data: Awaited<ReturnType<typeof getTheme>>;
  try {
    data = q
      ? await searchTheme(kind, theme.tag, fit, page, q)
      : await getTheme(kind, theme.tag, fit, page);
  } catch (error) {
    unstable_rethrow(error);
    console.error(error);
    return <NoAnswer />;
  }
  const { results, hasNextPage } = data;
  return (
    <section aria-labelledby="results" className="mt-10">
      <h2 id="results" className="sr-only">
        {theme.name} {kind}
      </h2>
      {results.length > 0 ? (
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
      ) : (
        <p className="wrap-anywhere">
          {page > 1 || hasNextPage ? (
            "There's nothing on this page."
          ) : q ? (
            <>
              Nothing here matches “{q}”. Check the spelling, or{" "}
              <Link href={searchHref({ q }, kind)} className={LINK}>
                search all {kind}
              </Link>
              .
            </>
          ) : (
            `There's no ${kind} with this theme yet.`
          )}
        </p>
      )}
      <PageSign
        className="mt-10"
        page={page}
        previous={page > 1 && themeHref(kind, theme.slug, page - 1, q)}
        next={hasNextPage && themeHref(kind, theme.slug, page + 1, q)}
      />
    </section>
  );
}

function CardsSkeleton() {
  return (
    <div role="status" className={`mt-10 animate-pulse ${CARD_GRID}`}>
      <span className="sr-only">Loading results</span>
      {Array.from({ length: 12 }, (_, i) => (
        <div key={i} className="aspect-[2/3] rounded-md bg-panel" />
      ))}
    </div>
  );
}
