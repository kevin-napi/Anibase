import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { redirect, unstable_rethrow } from "next/navigation";
import { Suspense } from "react";
import { ListRowButton } from "@/components/list-row-button";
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
import type { AnimeSummary } from "@/lib/types";

export const metadata: Metadata = { title: "My list" };

export default function ListPage({ searchParams }: PageProps<"/list">) {
  return (
    <div className="mx-auto max-w-4xl px-4 pt-10 sm:px-6">
      <h1 className="font-display text-4xl font-extrabold">My list</h1>
      <Suspense>
        <List searchParams={searchParams} />
      </Suspense>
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
            className="-mb-px border-b-2 border-transparent py-2 text-muted hover:text-paper aria-[current]:border-accent aria-[current]:font-semibold aria-[current]:text-paper"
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
          <Link href="/search" className="underline hover:text-accent">
            Find something to add
          </Link>
        </p>
      ) : (
        <ul className="divide-y divide-line">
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
  const cover = anime?.coverImage.extraLarge;
  const title = anime ? displayTitle(anime.title) : `Anime ${animeId}`;
  return (
    <li
      className="flex items-center gap-4 py-4"
      style={accentStyle(anime?.coverImage.color ?? null)}
    >
      <div className="relative h-20 w-14 shrink-0 overflow-hidden rounded-md bg-panel">
        {cover && (
          <Image
            src={cover}
            alt=""
            fill
            sizes="56px"
            className="object-cover"
          />
        )}
      </div>
      <div className="min-w-0 flex-1">
        {isMissing ? (
          <p>{title} is no longer available</p>
        ) : (
          <Link
            href={`/anime/${animeId}`}
            className="line-clamp-2 font-semibold hover:text-accent"
          >
            {title}
          </Link>
        )}
        <p className="mt-1 text-sm text-muted">
          {progress}
          {anime?.episodes ? ` of ${anime.episodes}` : ""} episodes,{" "}
          {score ? `rated ${score}` : "not rated"}
        </p>
      </div>
      {isMissing ? (
        <ListRowButton animeId={animeId} action="remove" label="Remove" />
      ) : (
        status === "watching" &&
        progress < (anime?.episodes ?? Infinity) && (
          <ListRowButton
            animeId={animeId}
            action="watched"
            label={`Watched ep ${progress + 1}`}
          />
        )
      )}
    </li>
  );
}
