import type { Metadata } from "next";
import Form from "next/form";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { KindTabs, SectionTabs } from "@/components/list-tabs";
import { EmptyStation } from "@/components/shasho";
import { PageLinks } from "@/components/page-links";
import { SteadyList } from "@/components/steady-list";
import { StubButton } from "@/components/stub-button";
import { SubmitSelect } from "@/components/submit-select";
import { CutImage, ROW_STUB } from "@/components/ticket";
import { UndoTear } from "@/components/undo-tear";
import Link from "@/components/quiet-link";
import { accentStyle } from "@/lib/accent";
import { MAX_IDS } from "@/lib/anilist";
import { getCurrentUser } from "@/lib/auth";
import { browseHref } from "@/lib/browse";
import { displayTitle, humanize } from "@/lib/format";
import {
  isUnreleased,
  mediaLength,
  progressLabel,
  STATUS_LABELS,
  UNITS,
} from "@/lib/list";
import { getListCounts, type ListRow } from "@/lib/list-data";
import { countSection, loadList } from "@/lib/list-load";
import {
  firstSection,
  LIST_SORTS,
  listHref,
  parseListView,
  SORT_LABELS,
  type ListView,
} from "@/lib/list-view";
import type { AnimeSummary, MediaKind } from "@/lib/types";

export const metadata: Metadata = { title: "My list" };

export default function ListPage({ searchParams }: PageProps<"/list">) {
  return (
    <div className="mx-auto max-w-7xl px-4 pt-10 sm:px-6">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <h1 className="font-display text-4xl font-extrabold">My list</h1>
        <p className="flex flex-wrap gap-x-5">
          <Link href="/list/stats" className="underline hover:text-accent-ink">
            Stats
          </Link>
          <Link href="/list/recap" className="underline hover:text-accent-ink">
            Year recap
          </Link>
          <Link href="/list/import" className="underline hover:text-accent-ink">
            Import a list
          </Link>
        </p>
      </div>
      <UndoTear>
        <Suspense>
          <List searchParams={searchParams} />
        </Suspense>
      </UndoTear>
    </div>
  );
}

async function List({
  searchParams,
}: Pick<PageProps<"/list">, "searchParams">) {
  const params = await searchParams;
  let view = parseListView(params);
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in?next=/list");
  if (!params.status && !params.from && !view.q) {
    const counts = await getListCounts(user.id, view.kind);
    view = { ...view, status: firstSection(counts) };
  }
  const { counts, page, lastPage, rows, anime } = await loadList(user.id, view);

  return (
    <>
      <KindTabs view={view} className="mt-5" />

      {/* Keyed so the fields follow when a link changes the view. */}
      <Form
        key={listHref(view)}
        action="/list"
        className="mt-4 flex flex-wrap gap-3"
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
        {view.kind === "manga" && (
          <input type="hidden" name="kind" value="manga" />
        )}
      </Form>

      <SectionTabs view={view} counts={counts} />

      {!anime && (
        <p role="alert" className="mt-6">
          {view.q
            ? "Search isn't responding right now. Your list is safe; try again in a minute."
            : "Titles and covers aren't loading right now. Your list is safe; try again in a minute."}
        </p>
      )}
      {rows.length > 0 ? (
        <SteadyList
          // Another section is another list, not one that moved.
          key={`list ${listHref({ ...view, page })}`}
          order={rows
            .map((row) => `${row.mediaId}:${row.status}:${row.progress}`)
            .join()}
          className="mt-6 grid grid-cols-1 gap-x-5 gap-y-2.5 lg:grid-cols-2"
        >
          {rows.map((row) => (
            <Row
              key={row.mediaId}
              kind={view.kind}
              row={row}
              anime={anime?.get(row.mediaId)}
              isMissing={anime !== null && !anime.has(row.mediaId)}
              showStatus={view.status === "all"}
            />
          ))}
        </SteadyList>
      ) : (
        anime &&
        (!view.q && countSection(counts, "all") === 0 ? (
          <NothingYet kind={view.kind} />
        ) : (
          <Empty view={view} />
        ))
      )}
      {anime && view.q && anime.size === MAX_IDS && (
        <p className="mt-6 text-muted">
          These are the first {MAX_IDS} matches. Type more of the title to
          narrow them down.
        </p>
      )}
      <div className="mt-8">
        <PageLinks
          page={page}
          lastPage={lastPage}
          href={(number) => listHref({ ...view, page: number })}
        />
      </div>
    </>
  );
}

/** For a list without a single title. */
function NothingYet({ kind }: { kind: MediaKind }) {
  return (
    <div className="mt-8">
      <EmptyStation mood="asleep">
        <h2 className="mt-5 font-display text-2xl font-extrabold">
          Nothing on board yet
        </h2>
        <p className="mt-1 text-balance text-muted">
          Add {kind === "anime" ? "an anime" : "a manga"}, or bring your list
          from MyAnimeList or AniList.
        </p>
        <p className="mt-4 flex flex-wrap items-center justify-center gap-x-5 gap-y-3">
          <Link
            href={kind === "anime" ? "/list/import" : "/list/import?kind=manga"}
            className="rounded-md bg-accent px-4 py-2 font-semibold text-ink hover:bg-fg hover:text-page"
          >
            Import a list
          </Link>
          <Link
            href={browseHref(kind)}
            className="underline hover:text-accent-ink"
          >
            Find something to {kind === "anime" ? "watch" : "read"}
          </Link>
        </p>
      </EmptyStation>
    </div>
  );
}

function Empty({ view }: { view: ListView }) {
  return (
    <p className="mt-8">
      {view.q ? `Nothing here matches "${view.q}". ` : "Nothing here yet. "}
      <Link
        href={
          view.q
            ? listHref({ ...view, status: "all", q: "" })
            : browseHref(view.kind)
        }
        className="underline hover:text-accent-ink"
      >
        {view.q ? "See the whole list" : "Find something to add"}
      </Link>
    </p>
  );
}

const premiereDate = ({ season, seasonYear }: AnimeSummary) =>
  season && seasonYear ? `${humanize(season)} ${seasonYear}` : "no date yet";

function Row({
  kind,
  row: { mediaId, status, score, progress },
  anime,
  isMissing,
  showStatus,
}: {
  kind: MediaKind;
  row: ListRow;
  anime: AnimeSummary | undefined;
  isMissing: boolean;
  showStatus: boolean;
}) {
  const length = anime && mediaLength(kind, anime);
  const { unit, done } = UNITS[kind];
  const title = anime
    ? displayTitle(anime.title)
    : `${humanize(kind)} ${mediaId}`;
  const unreleased = anime !== undefined && isUnreleased(anime);
  const isOngoing =
    !unreleased && status === "watching" && progress < (length ?? Infinity);
  const details = [
    showStatus && STATUS_LABELS[kind][status],
    // Otherwise it's on the stub.
    isOngoing && score && `rated ${score}`,
    unreleased
      ? premiereDate(anime)
      : // Without a known length, completing it doesn't fill this in.
        (status !== "completed" || progress > 0) &&
        progressLabel(kind, progress, length ?? null),
  ]
    .filter(Boolean)
    .join(", ");

  let stub = (
    <div className={`${ROW_STUB} pointer-events-none`}>
      {unreleased ? (
        "Not out yet"
      ) : score ? (
        <>
          Rated
          <span className="font-display text-xl leading-none font-extrabold">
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
        kind={kind}
        mediaId={mediaId}
        title={title}
        action="remove"
        label={`Remove ${title}`}
      >
        Remove
      </StubButton>
    );
  } else if (isOngoing) {
    stub = (
      <StubButton
        kind={kind}
        mediaId={mediaId}
        title={title}
        action="next"
        from={progress}
        label={`${humanize(unit)} ${progress + 1}: tear off when ${done}`}
      >
        {humanize(unit)}
        <span className="font-display text-xl leading-none font-extrabold">
          {progress + 1}
        </span>
      </StubButton>
    );
  }

  return (
    <li
      className="ticket-wide group relative flex h-17"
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
              href={`/${kind}/${mediaId}`}
              title={title}
              className="block truncate font-display font-bold group-hover:text-accent-ink after:absolute after:inset-0"
            >
              {title}
            </Link>
          )}
          <p className="truncate text-sm text-muted">
            {details.charAt(0).toUpperCase() + details.slice(1)}
          </p>
        </div>
        {!unreleased && length && progress > 0 && progress < length && (
          <div className="absolute inset-x-0 bottom-0 h-1 bg-line">
            <div
              className="h-full bg-accent transition-[width] duration-300"
              style={{ width: `${(progress / length) * 100}%` }}
            />
          </div>
        )}
      </div>
      {stub}
    </li>
  );
}
