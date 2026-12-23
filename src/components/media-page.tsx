import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import type { Metadata } from "next";
import { Suspense } from "react";
import { AnimeCard, CARD_GRID } from "@/components/anime-card";
import { EpisodeTopics } from "@/components/episode-topics";
import { GenrePills } from "@/components/genre-pills";
import { ListPanel } from "@/components/list-panel";
import { LoadError } from "@/components/load-error";
import { Reviews } from "@/components/reviews";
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
  const related = anime.relations.edges.filter(({ node }) => !node.isAdult);

  return (
    <article style={accentStyle(anime.coverImage.color)}>
      <div
        className={`relative bg-sky ${anime.bannerImage ? "h-48 sm:h-80" : "h-32"}`}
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
        <div className={`${TICKET} -mt-20 sm:-mt-28 sm:min-h-80`}>
          <TicketBody>
            <CutImage
              src={anime.coverImage.extraLarge}
              alt={`${title} cover art`}
              color={anime.coverImage.color}
              sizes="(min-width: 640px) 240px, 128px"
              preload
              className="w-32 sm:w-60"
            />
            <div className="flex min-w-0 flex-1 flex-col py-5 pr-4 pl-2 sm:py-7 sm:pr-8 sm:pl-4">
              <h1 className="font-display text-2xl leading-tight font-extrabold text-balance wrap-anywhere sm:text-4xl lg:text-5xl">
                {title}
              </h1>
              {anime.title.romaji && anime.title.romaji !== title && (
                <p className="mt-2 text-sm text-muted sm:text-base">
                  {anime.title.romaji}
                </p>
              )}
              <div className="mt-4 mb-6">
                <GenrePills kind={kind} genres={anime.genres} />
              </div>
              <div className="mt-auto flex flex-wrap gap-x-6 gap-y-2">
                {anime.trailer?.site === "youtube" && anime.trailer.id && (
                  <a
                    className="underline hover:text-accent-ink"
                    href={`https://www.youtube.com/watch?v=${encodeURIComponent(anime.trailer.id)}`}
                  >
                    Watch the trailer
                  </a>
                )}
                <a
                  className="underline hover:text-accent-ink"
                  href={anime.siteUrl}
                >
                  View on AniList
                </a>
              </div>
            </div>
          </TicketBody>
          <Suspense
            fallback={
              <TicketStub
                stub={{ top: "", main: "", bottom: "" }}
                className="min-h-11 lg:w-44"
              />
            }
          >
            <DetailStub kind={kind} anime={anime} />
          </Suspense>
        </div>

        <div className="mt-8 grid gap-x-12 gap-y-8 md:grid-cols-[220px_1fr]">
          <div className="min-w-0 md:order-last">
            <Suspense fallback={<div className="mb-8 h-44" />}>
              <ListPanel kind={kind} media={anime} />
            </Suspense>
            <p className="max-w-prose leading-relaxed whitespace-pre-line">
              {plainDescription(anime.description) || "No synopsis yet."}
            </p>
          </div>
          <Facts kind={kind} anime={anime} />
        </div>

        <Characters edges={anime.characters.edges} />

        {kind === "anime" && (
          <Suspense>
            <EpisodeTopics mediaId={anime.id} color={anime.coverImage.color} />
          </Suspense>
        )}

        <Suspense>
          <Reviews kind={kind} media={anime} searchParams={searchParams} />
        </Suspense>

        {related.length > 0 && (
          <section className="mt-14">
            <h2 className="mb-5 font-display text-2xl font-bold">Related</h2>
            <div className={CARD_GRID}>
              {related.map(({ node, relationType }) => (
                <AnimeCard
                  key={node.id}
                  anime={node}
                  kind={node.type === "ANIME" ? "anime" : "manga"}
                  meta={humanize(relationType)}
                />
              ))}
            </div>
          </section>
        )}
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
      className="lg:w-44"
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
    <dl className="grid grid-cols-2 gap-4 self-start rounded-lg bg-panel p-5 text-sm shadow-[0_3px_0_var(--color-line)] md:grid-cols-1">
      {facts.map(
        ([label, value]) =>
          value && (
            <div key={label}>
              <dt className="text-muted">{label}</dt>
              <dd className="font-semibold">{value}</dd>
            </div>
          ),
      )}
    </dl>
  );
}

function Characters({ edges }: Pick<MediaDetail["characters"], "edges">) {
  if (edges.length === 0) return null;
  return (
    <section className="mt-14">
      <h2 className="mb-5 font-display text-2xl font-bold">Characters</h2>
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {edges.map(({ node, role, voiceActors }) => (
          <li
            key={node.id}
            className="group relative flex overflow-hidden rounded-lg bg-panel shadow-[0_3px_0_var(--color-line)]"
          >
            <CutImage
              src={node.image.large}
              sizes="80px"
              className="h-28 w-20"
            />
            <div className="min-w-0 self-center py-3 pr-4 pl-2">
              <p className="font-semibold">
                <Link
                  href={`/character/${node.id}`}
                  className="hover:text-accent-ink after:absolute after:inset-0"
                >
                  {node.name.full}
                </Link>
              </p>
              <p className="text-sm text-muted">{humanize(role)}</p>
              {voiceActors[0] && (
                <p className="text-sm text-muted">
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
      </ul>
    </section>
  );
}

function DetailSkeleton() {
  return (
    <div role="status" className="animate-pulse">
      <span className="sr-only">Loading anime details</span>
      <div className="h-48 bg-panel sm:h-80" />
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="relative -mt-20 h-72 rounded-lg border border-fg/35 bg-panel sm:-mt-28 sm:h-80" />
      </div>
    </div>
  );
}
