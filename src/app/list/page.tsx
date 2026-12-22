import type { Metadata } from "next";
import Link from "next/link";
import { redirect, unstable_rethrow } from "next/navigation";
import { Suspense } from "react";
import { StubButton } from "@/components/stub-button";
import { CutImage, TICKET, TicketBody, TicketStub } from "@/components/ticket";
import { UndoTear } from "@/components/undo-tear";
import { accentStyle } from "@/lib/accent";
import { getAnimeByIds, MAX_IDS } from "@/lib/anilist";
import { getCurrentUser } from "@/lib/auth";
import { displayTitle } from "@/lib/format";
import {
  isListStatus,
  LIST_STATUSES,
  STATUS_LABELS,
  type ListEntry,
  type ListStatus,
} from "@/lib/list";
import { getListCounts, getListPage } from "@/lib/list-data";
import { ratingStub } from "@/lib/ticket";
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

function listHref(status: ListStatus, page = 1) {
  return `/list?status=${status}${page > 1 ? `&page=${page}` : ""}`;
}

async function List({
  searchParams,
}: Pick<PageProps<"/list">, "searchParams">) {
  const params = await searchParams;
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in?next=/list");

  const status = isListStatus(params.status) ? params.status : "watching";
  const counts = await getListCounts(user.id);
  const total = counts[status] ?? 0;
  const lastPage = Math.max(1, Math.ceil(total / MAX_IDS));
  const requested = Math.trunc(Number(params.page)) || 1;
  const page = Math.min(Math.max(requested, 1), lastPage);

  const entries = await getListPage(user.id, status, page, MAX_IDS);
  // The list itself still works without AniList, just with no titles or covers.
  const anime = await getAnimeByIds(entries.map((e) => e.animeId)).catch(
    (error) => {
      unstable_rethrow(error); // Next.js signals prerendering with errors.
      console.error(error);
      return null;
    },
  );

  return (
    <>
      <nav
        aria-label="List sections"
        className="mt-6 flex flex-wrap gap-x-6 gap-y-2 border-b border-line"
      >
        {LIST_STATUSES.map((option) => (
          <Link
            key={option}
            href={listHref(option)}
            aria-current={option === status ? "page" : undefined}
            className="-mb-px border-b-2 border-transparent py-2 text-muted hover:text-fg aria-[current]:border-accent aria-[current]:font-semibold aria-[current]:text-fg"
          >
            {STATUS_LABELS[option]} {counts[option] ?? 0}
          </Link>
        ))}
      </nav>

      {!anime && (
        <p role="alert" className="mt-6">
          Titles and covers aren&apos;t loading right now. Your list is safe;
          try again in a minute.
        </p>
      )}
      {entries.length === 0 ? (
        <p className="mt-8">
          Nothing here yet.{" "}
          <Link href="/search" className="underline hover:text-accent-ink">
            Find something to add
          </Link>
        </p>
      ) : (
        <ul className="mt-8 grid grid-cols-1 gap-5 lg:grid-cols-2">
          {entries.map((entry) => (
            <Row
              key={entry.animeId}
              entry={entry}
              anime={anime?.get(entry.animeId)}
              isMissing={anime !== null && !anime.has(entry.animeId)}
            />
          ))}
        </ul>
      )}

      {lastPage > 1 && (
        <nav
          aria-label="Pages"
          className="mt-8 flex items-center justify-center gap-6"
        >
          {page > 1 && (
            <Link className="underline" href={listHref(status, page - 1)}>
              Previous
            </Link>
          )}
          <span className="text-muted">
            Page {page} of {lastPage}
          </span>
          {page < lastPage && (
            <Link className="underline" href={listHref(status, page + 1)}>
              Next
            </Link>
          )}
        </nav>
      )}
    </>
  );
}

function Row({
  entry,
  anime,
  isMissing,
}: {
  entry: ListEntry & { animeId: number };
  anime: AnimeSummary | undefined;
  isMissing: boolean;
}) {
  const { animeId, status, score, progress } = entry;
  const episodes = anime?.episodes;
  const title = anime ? displayTitle(anime.title) : `Anime ${animeId}`;
  const isWatching = status === "watching" && progress < (episodes ?? Infinity);

  let stub = <TicketStub stub={ratingStub(entry)} />;
  if (isMissing) {
    stub = (
      <StubButton
        animeId={animeId}
        title={title}
        action="remove"
        label={`Remove ${title}`}
        stub={{ top: "Unavailable", main: "Remove", bottom: "" }}
      />
    );
  } else if (isWatching) {
    stub = (
      <StubButton
        animeId={animeId}
        title={title}
        action="watched"
        label={`Episode ${progress + 1}: tear off when watched`}
        stub={{
          top: "Episode",
          main: String(progress + 1),
          bottom: "Tear off when watched",
        }}
      />
    );
  }

  return (
    <li
      className={`group ${TICKET} sm:h-36`}
      style={accentStyle(anime?.coverImage.color ?? null)}
    >
      <TicketBody>
        <CutImage
          src={anime?.coverImage.extraLarge}
          color={anime?.coverImage.color}
          sizes="112px"
          className="w-24 sm:w-28"
        />
        <div className="flex min-h-32 min-w-0 flex-1 flex-col py-4 pr-4 pl-2">
          {isMissing ? (
            <p>{title} is no longer available</p>
          ) : (
            <Link
              href={`/anime/${animeId}`}
              className="line-clamp-2 font-display text-lg leading-tight font-bold group-hover:text-accent-ink after:absolute after:inset-0"
            >
              {title}
            </Link>
          )}
          <p className="mt-auto pt-2 text-sm text-muted">
            {progress}
            {episodes ? ` of ${episodes}` : ""}{" "}
            {(episodes ?? progress) === 1 ? "episode" : "episodes"}
            {isWatching && score ? `, rated ${score}` : ""}
          </p>
          {episodes && (
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-line">
              <div
                className="h-full bg-accent transition-[width] duration-300"
                style={{ width: `${Math.min(progress / episodes, 1) * 100}%` }}
              />
            </div>
          )}
        </div>
      </TicketBody>
      {stub}
    </li>
  );
}
