import Image from "next/image";
import { unstable_rethrow } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { getTop } from "@/lib/anilist";
import { displayTitle, humanize, outOfTen } from "@/lib/format";
import { smallCover } from "@/lib/image-sizes";
import { mediaLength } from "@/lib/list";
import {
  parseTop,
  rankOf,
  TOP_LISTS,
  TOP_PAGE_SIZE,
  TOP_PAGES,
  topHref,
  type TopList,
  type TopMedia,
} from "@/lib/top";
import { MEDIA_KINDS, type MediaKind } from "@/lib/types";
import { PageSign } from "./page-links";
import Link from "./quiet-link";

type Props = {
  kind: MediaKind;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

/** The top 100s, on a board like the ones at a station. */
export function TopPage({ kind, searchParams }: Props) {
  return (
    <div className="mx-auto max-w-7xl px-4 pt-10 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
        <h1 className="font-display text-3xl leading-none font-extrabold sm:text-5xl">
          Top {kind}
        </h1>
        <nav
          aria-label="Anime or manga"
          className="flex rounded-md bg-panel font-semibold shadow-[0_3px_0_var(--color-line)]"
        >
          {MEDIA_KINDS.map((other) => (
            <Link
              key={other}
              href={topHref(other)}
              aria-current={other === kind ? "page" : undefined}
              className="rounded-md px-4 py-2 hover:text-accent-ink aria-[current]:bg-accent aria-[current]:text-ink"
            >
              {humanize(other)}
            </Link>
          ))}
        </nav>
      </div>
      <Suspense fallback={<BoardFrame isLoading />}>
        <Board kind={kind} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Board({ kind, searchParams }: Props) {
  const { list, page } = parseTop(kind, await searchParams);
  return (
    <>
      <nav aria-label="Lists" className="mt-5 flex flex-wrap gap-2.5">
        {TOP_LISTS[kind].map(({ id, label }) => (
          <Link
            key={id}
            href={topHref(kind, id)}
            aria-current={id === list.id ? "page" : undefined}
            className="rounded-md bg-panel px-3.5 py-2 text-sm font-semibold shadow-[0_3px_0_var(--color-line)] hover:text-accent-ink aria-[current]:bg-fg aria-[current]:text-page sm:text-base"
          >
            {label}
          </Link>
        ))}
      </nav>
      <Suspense
        key={`${list.id} ${page}`}
        fallback={<BoardFrame title={list.title} isLoading />}
      >
        <Rows kind={kind} list={list} page={page} />
      </Suspense>
    </>
  );
}

type RowsProps = { kind: MediaKind; list: TopList; page: number };

async function Rows({ kind, list, page }: RowsProps) {
  // Per request, so builds never depend on AniList being up.
  await connection();
  let data: Awaited<ReturnType<typeof getTop>>;
  try {
    data = await getTop(kind, list.filters, page);
  } catch (error) {
    unstable_rethrow(error);
    console.error(error);
    return (
      <BoardFrame title={list.title}>
        <p className="border-t border-line py-6">
          This list isn&apos;t loading right now: AniList, where our data comes
          from, didn&apos;t respond. Wait a minute, then reload the page.
        </p>
      </BoardFrame>
    );
  }
  const { media, hasNextPage } = data;
  return (
    <>
      <BoardFrame title={list.title}>
        {media.length === 0 ? (
          <p className="border-t border-line py-6">
            There&apos;s nothing on this page.
          </p>
        ) : (
          <ol start={rankOf(page, 0)}>
            {media.map((item, index) => (
              <Row
                key={item.id}
                kind={kind}
                media={item}
                rank={rankOf(page, index)}
                note={noteOf(list, item)}
                isEarly={page === 1 && index < 5}
              />
            ))}
          </ol>
        )}
      </BoardFrame>
      <PageSign
        className="mt-10"
        page={page}
        previous={page > 1 && topHref(kind, list.id, page - 1)}
        next={
          hasNextPage && page < TOP_PAGES && topHref(kind, list.id, page + 1)
        }
      />
    </>
  );
}

type FrameProps = {
  title?: string;
  isLoading?: boolean;
  children?: React.ReactNode;
};

/** It has the colors of the night, also by day. */
function BoardFrame({ title, isLoading = false, children }: FrameProps) {
  return (
    <section
      aria-label={title}
      className="board mt-6 rounded-xl bg-town px-3 pt-4 pb-2 text-fg shadow-[0_5px_0_var(--color-line)] sm:px-6 sm:pt-5 sm:pb-4"
    >
      <div className="min-h-9 pb-3 font-semibold text-sun">
        {title && <h2>{title}</h2>}
      </div>
      {isLoading ? (
        <div role="status" className="h-[60rem] border-t border-line">
          <span className="sr-only">Loading the list</span>
        </div>
      ) : (
        children
      )}
    </section>
  );
}

const number = new Intl.NumberFormat("en-US");

/** What a list goes by, or how many people know it. */
function noteOf(list: TopList, { popularity, favourites }: TopMedia) {
  return list.filters.sort === "FAVOURITES_DESC"
    ? favourites !== null && `Favorite of ${number.format(favourites)}`
    : popularity !== null && `On ${number.format(popularity)} lists`;
}

type RowProps = {
  kind: MediaKind;
  media: TopMedia;
  rank: number;
  note: string | false;
  isEarly: boolean;
};

function Row({ kind, media, rank, note, isEarly }: RowProps) {
  const { averageScore: score } = media;
  const length = mediaLength(kind, media);
  const unit = kind === "anime" ? "episodes" : "chapters";
  const year = media.startDate?.year;
  const facts = [
    ...(media.format ? [{ text: humanize(media.format), isExtra: false }] : []),
    ...(year ? [{ text: String(year), isExtra: false }] : []),
    // Last, as phones have no room for it.
    ...(length !== null && length > 1
      ? [{ text: `${length} ${unit}`, isExtra: true }]
      : []),
  ];
  return (
    <li className="group relative flex items-center gap-2.5 border-t border-line py-2.5 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 sm:gap-5">
      <span className="sr-only">Number {rank}</span>
      {/* The page with the 100 has room for three plates in every row. */}
      <Flaps
        text={String(rank).padStart(2, "0")}
        className={`text-sun sm:w-24 ${rank > rankOf(TOP_PAGES - 1, TOP_PAGE_SIZE - 1) ? "min-w-14.5" : ""}`}
      />
      <span
        className="relative aspect-[2/3] w-10 shrink-0 overflow-hidden rounded-sm bg-panel sm:w-12"
        style={{ backgroundColor: media.coverImage.color ?? undefined }}
      >
        {media.coverImage.extraLarge && (
          <Image
            src={media.coverImage.extraLarge}
            alt=""
            fill
            sizes={smallCover("48px")}
            preload={isEarly}
            className="object-cover"
          />
        )}
      </span>
      <div className="min-w-0 flex-1">
        <p className="line-clamp-2 leading-snug font-semibold sm:text-lg">
          <Link
            href={`/${kind}/${media.id}`}
            className="outline-none! group-hover:underline after:absolute after:inset-0"
          >
            {displayTitle(media.title)}
          </Link>
        </p>
        <p className="mt-0.5 text-sm text-muted">
          {facts.map(({ text, isExtra }, index) => (
            <span key={text} className={isExtra ? "max-sm:hidden" : undefined}>
              {index > 0 && " · "}
              {text}
            </span>
          ))}
        </p>
        {note && <p className="text-sm text-muted md:hidden">{note}</p>}
      </div>
      {note && (
        <p className="hidden shrink-0 text-sm text-muted md:block">{note}</p>
      )}
      {score !== null && (
        <>
          <span className="sr-only">Score: {outOfTen(score)} out of 10</span>
          <Flaps text={outOfTen(score)} />
        </>
      )}
    </li>
  );
}

/** Letters on the little plates of a departure board. */
function Flaps({ text, className = "" }: { text: string; className?: string }) {
  return (
    <span
      aria-hidden
      className={`flex shrink-0 gap-0.5 font-display text-base font-extrabold perspective-midrange sm:text-2xl ${className}`}
    >
      {[...text].map((letter, index) => (
        <span
          key={index}
          style={{ animationDelay: `${index * 70}ms` }}
          className={`flap grid h-7 place-items-center rounded-sm sm:h-10 ${letter === "." ? "w-2.5 sm:w-3.5" : "w-4.5 sm:w-7"}`}
        >
          {letter}
        </span>
      ))}
    </span>
  );
}
