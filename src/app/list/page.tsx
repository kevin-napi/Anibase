import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { redirect, unstable_rethrow } from "next/navigation";
import { Suspense } from "react";
import { StubButton } from "@/components/stub-button";
import { SubmitSelect } from "@/components/submit-select";
import { CutImage, ROW_STUB } from "@/components/ticket";
import { UndoTear } from "@/components/undo-tear";
import { accentStyle } from "@/lib/accent";
import { findAmong, getAnimeByIds, MAX_IDS } from "@/lib/anilist";
import { getCurrentUser } from "@/lib/auth";
import { displayTitle } from "@/lib/format";
import { LIST_STATUSES, STATUS_LABELS, type ListStatus } from "@/lib/list";
import {
  getListCounts,
  getListIds,
  getListPage,
  type ListRow,
} from "@/lib/list-data";
import {
  LIST_SORTS,
  listHref,
  pageNumbers,
  parseListView,
  SORT_LABELS,
  type ListView,
} from "@/lib/list-view";
import type { AnimeSummary } from "@/lib/types";

export const metadata: Metadata = { title: "My list" };

export default function ListPage({ searchParams }: PageProps<"/list">) {
  return (
    <div className="mx-auto max-w-7xl px-4 pt-10 sm:px-6">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <h1 className="font-display text-4xl font-extrabold">My list</h1>
        <Link href="/list/import" className="underline hover:text-accent-ink">
          Import a list
        </Link>
      </div>
      <UndoTear>
        <Suspense>
          <List searchParams={searchParams} />
        </Suspense>
      </UndoTear>
    </div>
  );
}

const SECTIONS = [...LIST_STATUSES, "all"] as const;
const SECTION_LABELS = { ...STATUS_LABELS, all: "All" };

/** Null when AniList isn't responding. */
async function orNull<T>(request: Promise<T>): Promise<T | null> {
  try {
    return await request;
  } catch (error) {
    unstable_rethrow(error); // Next.js signals prerendering with errors.
    console.error(error);
    return null;
  }
}

type Loaded = {
  counts: Partial<Record<ListStatus, number>>;
  page: number;
  lastPage: number;
  rows: ListRow[];
  /** Null when AniList isn't responding. */
  anime: Map<number, AnimeSummary> | null;
};

const byId = (anime: AnimeSummary[]) =>
  new Map(anime.map((item) => [item.id, item]));

/** Puts rows in the order AniList returned the anime. */
function inOrder(rows: ListRow[], anime: AnimeSummary[]): ListRow[] {
  const found = new Map(rows.map((row) => [row.animeId, row]));
  return anime.flatMap(({ id }) => found.get(id) ?? []);
}

async function loadList(userId: string, view: ListView): Promise<Loaded> {
  // Only AniList knows titles and dates.
  const aniListSort =
    view.sort === "title" || view.sort === "newest" ? view.sort : null;

  if (view.q) {
    const matches = await orNull(
      getListIds(userId, "all").then((ids) =>
        findAmong(ids, { q: view.q, sort: aniListSort ?? "match", page: 1 }),
      ),
    );
    const ids = matches?.map((item) => item.id) ?? [];
    const [counts, rows] = await Promise.all([
      getListCounts(userId, ids),
      getListPage(userId, { ...view, page: 1 }, MAX_IDS, ids),
    ]);
    return {
      counts,
      page: 1,
      lastPage: 1,
      rows: aniListSort ? inOrder(rows, matches ?? []) : rows,
      anime: matches && byId(matches),
    };
  }

  const counts = await getListCounts(userId);
  const lastPage = Math.max(
    1,
    Math.ceil(countSection(counts, view.status) / MAX_IDS),
  );
  const page = Math.min(view.page, lastPage);

  if (aniListSort) {
    const ids = await getListIds(userId, view.status);
    const anime = await orNull(
      findAmong(ids, { q: "", sort: aniListSort, page }),
    );
    if (anime) {
      const rows = await getListPage(
        userId,
        { ...view, page: 1 },
        MAX_IDS,
        anime.map((item) => item.id),
      );
      return {
        counts,
        page,
        lastPage,
        rows: inOrder(rows, anime),
        anime: byId(anime),
      };
    }
  }

  const rows = await getListPage(userId, { ...view, page }, MAX_IDS);
  // The list itself still works without AniList, just with no titles or covers.
  const anime = aniListSort
    ? null
    : await orNull(getAnimeByIds(rows.map((row) => row.animeId)));
  return { counts, page, lastPage, rows, anime };
}

function countSection(
  counts: Loaded["counts"],
  section: ListView["status"],
): number {
  return section === "all"
    ? LIST_STATUSES.reduce((sum, status) => sum + (counts[status] ?? 0), 0)
    : (counts[section] ?? 0);
}

async function List({
  searchParams,
}: Pick<PageProps<"/list">, "searchParams">) {
  const view = parseListView(await searchParams);
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in?next=/list");
  const { counts, page, lastPage, rows, anime } = await loadList(user.id, view);

  return (
    <>
      {/* Keyed so the fields follow when a link changes the view. */}
      <Form
        key={listHref(view)}
        action="/list"
        className="mt-6 flex flex-wrap gap-3"
      >
        <input
          type="search"
          name="q"
          defaultValue={view.q}
          maxLength={100}
          aria-label="Search my list"
          placeholder="Search my list"
          className="min-w-0 flex-1 rounded-md border border-line bg-panel px-4 py-2.5 placeholder:text-muted"
        />
        <button className="rounded-md bg-accent px-5 py-2.5 font-semibold text-ink hover:bg-fg hover:text-page">
          Search
        </button>
        <SubmitSelect
          name="sort"
          aria-label="Sort by"
          defaultValue={view.sort}
          className="w-full rounded-md border border-line bg-panel px-3 py-2.5 sm:w-auto"
        >
          {LIST_SORTS.map((sort) => (
            <option key={sort} value={sort}>
              {SORT_LABELS[sort]}
            </option>
          ))}
        </SubmitSelect>
        <input
          type="hidden"
          name={view.q ? "status" : "from"}
          value={view.status}
        />
      </Form>

      <nav
        aria-label="List sections"
        className="mt-5 flex flex-wrap gap-x-5 border-b sm:gap-x-6 border-line"
      >
        {SECTIONS.map((section) => (
          <Link
            key={section}
            href={listHref({ ...view, status: section, page: 1 })}
            aria-current={section === view.status ? "page" : undefined}
            className="-mb-px border-b-2 border-transparent py-2 text-muted hover:text-fg aria-[current]:border-accent aria-[current]:font-semibold aria-[current]:text-fg"
          >
            {SECTION_LABELS[section]} {countSection(counts, section)}
          </Link>
        ))}
      </nav>

      {!anime && (
        <p role="alert" className="mt-6">
          {view.q
            ? "Search isn't responding right now. Your list is safe; try again in a minute."
            : "Titles and covers aren't loading right now. Your list is safe; try again in a minute."}
        </p>
      )}
      {rows.length > 0 ? (
        <ul className="mt-6 grid grid-cols-1 gap-x-5 gap-y-2.5 lg:grid-cols-2">
          {rows.map((row) => (
            <Row
              key={row.animeId}
              row={row}
              anime={anime?.get(row.animeId)}
              isMissing={anime !== null && !anime.has(row.animeId)}
              showStatus={view.status === "all"}
            />
          ))}
        </ul>
      ) : (
        anime && <Empty view={view} />
      )}
      {anime && view.q && anime.size === MAX_IDS && (
        <p className="mt-6 text-muted">
          These are the first {MAX_IDS} matches. Type more of the title to
          narrow them down.
        </p>
      )}
      {lastPage > 1 && <Pages view={view} page={page} lastPage={lastPage} />}
    </>
  );
}

function Empty({ view }: { view: ListView }) {
  return (
    <p className="mt-8">
      {view.q ? `Nothing here matches "${view.q}". ` : "Nothing here yet. "}
      <Link
        href={view.q ? listHref({ ...view, status: "all", q: "" }) : "/search"}
        className="underline hover:text-accent-ink"
      >
        {view.q ? "See the whole list" : "Find something to add"}
      </Link>
    </p>
  );
}

function Pages({
  view,
  page,
  lastPage,
}: {
  view: ListView;
  page: number;
  lastPage: number;
}) {
  const numbers = pageNumbers(page, lastPage);
  return (
    <nav aria-label="Pages" className="mt-8">
      <ul className="flex flex-wrap items-center justify-center gap-2">
        {numbers.map((number, index) => (
          <li key={number} className="flex items-center gap-2">
            {index > 0 && number - numbers[index - 1] > 1 && (
              <span className="text-muted">…</span>
            )}
            <Link
              href={listHref({ ...view, page: number })}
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

function Row({
  row: { animeId, status, score, progress },
  anime,
  isMissing,
  showStatus,
}: {
  row: ListRow;
  anime: AnimeSummary | undefined;
  isMissing: boolean;
  showStatus: boolean;
}) {
  const episodes = anime?.episodes;
  const title = anime ? displayTitle(anime.title) : `Anime ${animeId}`;
  const isWatching = status === "watching" && progress < (episodes ?? Infinity);

  let stub = (
    <div className={`${ROW_STUB} pointer-events-none`}>
      {score ? (
        <>
          <span className="sr-only">You rated it</span>
          <span className="font-display text-2xl leading-none font-extrabold">
            {score}
          </span>
        </>
      ) : (
        "Not rated"
      )}
    </div>
  );
  if (isMissing) {
    stub = (
      <StubButton
        animeId={animeId}
        title={title}
        action="remove"
        label={`Remove ${title}`}
      >
        Remove
      </StubButton>
    );
  } else if (isWatching) {
    stub = (
      <StubButton
        animeId={animeId}
        title={title}
        action="watched"
        label={`Episode ${progress + 1}: tear off when watched`}
      >
        Episode
        <span className="font-display text-xl leading-none font-extrabold">
          {progress + 1}
        </span>
      </StubButton>
    );
  }

  return (
    <li
      className="ticket-wide paper-shadow group relative flex h-16"
      style={accentStyle(anime?.coverImage.color ?? null)}
    >
      <div className="ticket-body relative flex min-w-0 flex-1 overflow-hidden rounded-l-lg bg-panel">
        <CutImage
          src={anime?.coverImage.extraLarge}
          color={anime?.coverImage.color}
          sizes="64px"
          className="w-14"
        />
        <div className="min-w-0 flex-1 self-center pr-3 pl-2">
          {isMissing ? (
            <p className="truncate">{title} is no longer available</p>
          ) : (
            <Link
              href={`/anime/${animeId}`}
              title={title}
              className="block truncate font-display font-bold group-hover:text-accent-ink after:absolute after:inset-0"
            >
              {title}
            </Link>
          )}
          <p className="truncate text-sm text-muted">
            {showStatus && `${STATUS_LABELS[status]}, `}
            {isWatching &&
              score &&
              `${showStatus ? "rated" : "Rated"} ${score}, `}
            {progress}
            {episodes ? ` of ${episodes}` : ""}{" "}
            {(episodes ?? progress) === 1 ? "episode" : "episodes"}
          </p>
        </div>
        {episodes && progress > 0 && progress < episodes && (
          <div className="absolute inset-x-0 bottom-0 h-1 bg-line">
            <div
              className="h-full bg-accent transition-[width] duration-300"
              style={{ width: `${(progress / episodes) * 100}%` }}
            />
          </div>
        )}
      </div>
      {stub}
    </li>
  );
}
