import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import type { Metadata } from "next";
import { Suspense } from "react";
import { EpisodeTopics } from "@/components/episode-topics";
import { FoldedList } from "@/components/folded-list";
import { GenrePills } from "@/components/genre-pills";
import { ListPanel } from "@/components/list-panel";
import { LoadError } from "@/components/load-error";
import { Reviews } from "@/components/reviews";
import { Synopsis } from "@/components/synopsis";
import { CutImage, TICKET, TicketBody, TicketStub } from "@/components/ticket";
import { accentStyle } from "@/lib/accent";
import { getMedia } from "@/lib/anilist";
import {
  displayTitle,
  humanize,
  parseId,
  plainDescription,
} from "@/lib/format";
import { detailStub, scoreStub } from "@/lib/ticket";
import type { MediaDetail, MediaKind } from "@/lib/types";

type MetadataProps = { kind: MediaKind; params: Promise<{ id: string }> };
type Props = MetadataProps & {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function mediaMetadata({
  kind,
  params,
}: MetadataProps): Promise<Metadata> {
  const id = parseId((await params).id);
  const media = id && (await getMedia(kind, id).catch(() => null));
  if (!media) return { title: humanize(kind) };
  return {
    title: displayTitle(media.title),
    description: plainDescription(media.description).slice(0, 160),
    openGraph: { images: media.coverImage.extraLarge ?? undefined },
  };
}

/** The page for one anime or one manga. */
export function MediaPage(props: Props) {
  return (
    <Suspense fallback={<DetailSkeleton />}>
      <MediaDetails {...props} />
    </Suspense>
  );
}

async function MediaDetails({ kind, params, searchParams }: Props) {
  const id = parseId((await params).id);
  if (!id) notFound();

  let anime: MediaDetail | null;
  try {
    anime = await getMedia(kind, id);
  } catch (error) {
    console.error(error);
    return <LoadError />;
  }
  if (!anime) notFound();

  const title = displayTitle(anime.title);
  const synopsis = plainDescription(anime.description) || "No synopsis yet.";

  return (
    <article style={accentStyle(anime.coverImage.color)}>
      <div
        className={`relative bg-sky ${anime.bannerImage ? "h-32 sm:h-48" : "h-20"}`}
      >
        {anime.bannerImage && (
          <Image
            src={anime.bannerImage}
            alt=""
            fill
            preload
            sizes="100vw"
            className="object-cover"
          />
        )}
      </div>

      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className={`${TICKET} -mt-12 sm:-mt-20 sm:min-h-64`}>
          <TicketBody>
            <div className="grid min-w-0 flex-1 grid-cols-[7rem_1fr] sm:grid-cols-[12rem_1fr] sm:grid-rows-[auto_1fr]">
              <CutImage
                src={anime.coverImage.extraLarge}
                alt={`${title} cover art`}
                color={anime.coverImage.color}
                sizes="(min-width: 640px) 192px, 112px"
                preload
                className="min-h-40 sm:row-span-2"
              />
              <div className="min-w-0 pt-4 pr-4 pl-2 sm:pt-5 sm:pr-6 sm:pl-4">
                <h1 className="font-display text-2xl leading-tight font-extrabold text-balance wrap-anywhere sm:text-3xl lg:text-4xl">
                  {title}
                </h1>
                {anime.title.romaji && anime.title.romaji !== title && (
                  <p className="mt-1 text-sm text-muted">
                    {anime.title.romaji}
                  </p>
                )}
                <div className="mt-3">
                  <GenrePills kind={kind} genres={anime.genres} />
                </div>
              </div>
              <div className="col-span-2 flex min-w-0 flex-col p-4 sm:col-span-1 sm:pt-3 sm:pr-6 sm:pb-5">
                <Synopsis text={synopsis} />
                {anime.trailer?.site === "youtube" && anime.trailer.id && (
                  <div className="mt-auto pt-3">
                    <a
                      className="inline-flex items-center gap-2 rounded-md bg-accent px-3 py-1.5 text-sm font-semibold text-ink hover:bg-fg hover:text-page"
                      href={`https://www.youtube.com/watch?v=${encodeURIComponent(anime.trailer.id)}`}
                    >
                      <svg viewBox="0 0 12 14" className="h-3" aria-hidden>
                        <path d="M0 0v14l12-7z" fill="currentColor" />
                      </svg>
                      Watch the trailer
                    </a>
                  </div>
                )}
              </div>
            </div>
          </TicketBody>
          <Suspense
            fallback={
              <TicketStub
                stub={{ top: "", main: "", bottom: "" }}
                className="min-h-11 lg:w-40"
              />
            }
          >
            <DetailStub kind={kind} anime={anime} />
          </Suspense>
        </div>

        <div className="mt-5 grid gap-x-6 gap-y-5 md:grid-cols-[210px_1fr] md:grid-rows-[auto_1fr]">
          <div className="min-w-0 md:col-start-2">
            <Suspense fallback={<div className="h-28" />}>
              <ListPanel kind={kind} media={anime} />
            </Suspense>
          </div>
          <div className="min-w-0 md:col-start-1 md:row-span-2 md:row-start-1">
            <Facts kind={kind} anime={anime} />
          </div>
          <div className="min-w-0 space-y-7 md:col-start-2">
            <Related edges={anime.relations.edges} />
            <Characters edges={anime.characters.edges} />
            {kind === "anime" && (
              <Suspense>
                <EpisodeTopics
                  mediaId={anime.id}
                  color={anime.coverImage.color}
                />
              </Suspense>
            )}
            <Suspense>
              <Reviews kind={kind} media={anime} searchParams={searchParams} />
            </Suspense>
          </div>
        </div>
      </div>
    </article>
  );
}

async function DetailStub({
  kind,
  anime,
}: {
  kind: MediaKind;
  anime: MediaDetail;
}) {
  // Countdowns depend on the current time, so they can't be prerendered.
  if (anime.nextAiringEpisode) await connection();
  return (
    <TicketStub
      stub={kind === "anime" ? detailStub(anime) : scoreStub(anime)}
      className="lg:w-40"
    />
  );
}

function Facts({ kind, anime }: { kind: MediaKind; anime: MediaDetail }) {
  const authors =
    kind === "manga"
      ? anime.staff.edges
          .filter(({ role }) => /^(story|art|original creator)/i.test(role))
          .map(({ node }) => node.name.full)
      : [];
  const facts: [string, string | number | null | undefined][] = [
    ["AniList score", anime.averageScore && `${anime.averageScore}%`],
    ["Format", anime.format && humanize(anime.format)],
    ["Status", anime.status && humanize(anime.status)],
    ["Episodes", anime.episodes],
    ["Chapters", anime.chapters],
    ["Volumes", anime.volumes],
    ["Episode length", anime.duration && `${anime.duration} min`],
    [
      "Season",
      anime.season &&
        anime.seasonYear &&
        `${humanize(anime.season)} ${anime.seasonYear}`,
    ],
    ["Author", authors.join(", ")],
    ["Started", kind === "manga" ? anime.startDate.year : null],
    ["Studio", anime.studios.nodes.map((studio) => studio.name).join(", ")],
    ["Source", anime.source && humanize(anime.source)],
    ["On lists", anime.popularity?.toLocaleString("en-US")],
  ];
  return (
    <dl className="grid grid-cols-2 gap-x-4 min-[360px]:grid-cols-3 gap-y-2.5 rounded-lg bg-panel p-4 text-sm shadow-[0_3px_0_var(--color-line)] md:block md:space-y-1.5">
      {facts.map(
        ([label, value]) =>
          value && (
            <div key={label} className="md:flex md:justify-between md:gap-3">
              <dt className="shrink-0 text-muted">{label}</dt>
              <dd className="font-semibold wrap-anywhere md:text-right">
                {value}
              </dd>
            </div>
          ),
      )}
    </dl>
  );
}

const HEADING = "mb-3 font-display text-xl font-bold";
const TILES = "grid gap-3 sm:grid-cols-2 xl:grid-cols-3";
const TILE =
  "group relative flex overflow-hidden rounded-lg bg-panel shadow-[0_3px_0_var(--color-line)]";

/** What people look for most comes first, as only six show at first. */
const RELATIONS = ["SEQUEL", "PREQUEL", "ADAPTATION", "PARENT", "SIDE_STORY"];
const relationRank = (type: string) =>
  RELATIONS.includes(type) ? RELATIONS.indexOf(type) : RELATIONS.length;

function Related({ edges }: Pick<MediaDetail["relations"], "edges">) {
  const related = edges
    .filter(({ node }) => !node.isAdult)
    .toSorted(
      (a, b) => relationRank(a.relationType) - relationRank(b.relationType),
    );
  if (related.length === 0) return null;
  return (
    <section>
      <h2 className={HEADING}>Related</h2>
      <FoldedList count={related.length} className={TILES}>
        {related.map(({ node, relationType }) => (
          <li key={node.id} className={TILE}>
            <CutImage
              src={node.coverImage.extraLarge}
              color={node.coverImage.color}
              sizes="64px"
              className="h-20 w-16"
            />
            <div className="min-w-0 self-center py-1 pr-3 pl-2">
              <p className="line-clamp-2 text-sm font-semibold">
                <Link
                  href={`/${node.type === "ANIME" ? "anime" : "manga"}/${node.id}`}
                  className="hover:text-accent-ink after:absolute after:inset-0"
                >
                  {displayTitle(node.title)}
                </Link>
              </p>
              <p className="text-sm text-muted">
                {[relationType, node.format]
                  .flatMap((it) => (it ? humanize(it) : []))
                  .join(" · ")}
              </p>
            </div>
          </li>
        ))}
      </FoldedList>
    </section>
  );
}

function Characters({ edges }: Pick<MediaDetail["characters"], "edges">) {
  if (edges.length === 0) return null;
  return (
    <section>
      <h2 className={HEADING}>Characters</h2>
      <FoldedList count={edges.length} className={TILES}>
        {edges.map(({ node, role, voiceActors }) => (
          <li key={node.id} className={TILE}>
            <CutImage
              src={node.image.large}
              sizes="64px"
              className="h-20 w-16"
            />
            <div className="min-w-0 self-center py-1 pr-3 pl-2 leading-snug">
              <p className="truncate font-semibold">
                <Link
                  href={`/character/${node.id}`}
                  className="hover:text-accent-ink after:absolute after:inset-0"
                >
                  {node.name.full}
                </Link>
              </p>
              <p className="text-sm text-muted">{humanize(role)}</p>
              {voiceActors[0] && (
                <p className="truncate text-sm text-muted">
                  Voiced by{" "}
                  <Link
                    href={`/voice-actor/${voiceActors[0].id}`}
                    className="relative z-10 underline hover:text-accent-ink"
                  >
                    {voiceActors[0].name.full}
                  </Link>
                </p>
              )}
            </div>
          </li>
        ))}
      </FoldedList>
    </section>
  );
}

function DetailSkeleton() {
  return (
    <div role="status" className="animate-pulse">
      <span className="sr-only">Loading anime details</span>
      <div className="h-32 bg-panel sm:h-48" />
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="relative -mt-12 h-72 rounded-lg border border-fg/35 bg-panel sm:-mt-20 sm:h-64" />
      </div>
    </div>
  );
}
