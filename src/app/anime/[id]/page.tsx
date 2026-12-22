import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { AnimeCard, CARD_GRID } from "@/components/anime-card";
import { GenrePills } from "@/components/genre-pills";
import { ListPanel } from "@/components/list-panel";
import { LoadError } from "@/components/load-error";
import { CutImage, TICKET, TicketBody, TicketStub } from "@/components/ticket";
import { accentStyle } from "@/lib/accent";
import { getAnime } from "@/lib/anilist";
import { displayTitle, humanize, plainDescription } from "@/lib/format";
import { detailStub } from "@/lib/ticket";
import type { AnimeDetail } from "@/lib/types";

type Props = PageProps<"/anime/[id]">;

/** Returns null for anything that can't be an AniList (32-bit) id. */
function parseId(id: string): number | null {
  return /^[1-9]\d{0,8}$/.test(id) ? Number(id) : null;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const id = parseId((await params).id);
  const anime = id && (await getAnime(id).catch(() => null));
  if (!anime) return { title: "Anime" };
  return {
    title: displayTitle(anime.title),
    description: plainDescription(anime.description).slice(0, 160),
    openGraph: { images: anime.coverImage.extraLarge ?? undefined },
  };
}

export default function AnimePage({ params }: Props) {
  return (
    <Suspense fallback={<DetailSkeleton />}>
      <AnimeDetails params={params} />
    </Suspense>
  );
}

async function AnimeDetails({ params }: Pick<Props, "params">) {
  const id = parseId((await params).id);
  if (!id) notFound();

  let anime: AnimeDetail | null;
  try {
    anime = await getAnime(id);
  } catch (error) {
    console.error(error);
    return <LoadError />;
  }
  if (!anime) notFound();

  const title = displayTitle(anime.title);
  const related = anime.relations.edges.filter(
    ({ node }) => node.type === "ANIME" && !node.isAdult,
  );

  return (
    <article style={accentStyle(anime.coverImage.color)}>
      <div
        className={`relative bg-panel ${anime.bannerImage ? "h-48 sm:h-80" : "h-32"}`}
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
                <GenrePills genres={anime.genres} />
              </div>
              <div className="mt-auto flex flex-wrap gap-x-6 gap-y-2">
                {anime.trailer?.site === "youtube" && anime.trailer.id && (
                  <a
                    className="underline hover:text-accent"
                    href={`https://www.youtube.com/watch?v=${encodeURIComponent(anime.trailer.id)}`}
                  >
                    Watch the trailer
                  </a>
                )}
                <a className="underline hover:text-accent" href={anime.siteUrl}>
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
            <DetailStub anime={anime} />
          </Suspense>
        </div>

        <div className="mt-8 grid gap-x-12 gap-y-8 md:grid-cols-[1fr_200px]">
          <div className="min-w-0">
            <Suspense fallback={<div className="mb-8 h-44" />}>
              <ListPanel animeId={anime.id} episodes={anime.episodes} />
            </Suspense>
            <p className="max-w-prose leading-relaxed whitespace-pre-line">
              {plainDescription(anime.description) || "No synopsis yet."}
            </p>
          </div>
          <Facts anime={anime} />
        </div>

        <Characters edges={anime.characters.edges} />

        {related.length > 0 && (
          <section className="mt-14">
            <h2 className="mb-5 font-display text-2xl font-bold">
              Related anime
            </h2>
            <div className={CARD_GRID}>
              {related.map(({ node, relationType }) => (
                <AnimeCard
                  key={node.id}
                  anime={node}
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

async function DetailStub({ anime }: { anime: AnimeDetail }) {
  // Countdowns depend on the current time, so they can't be prerendered.
  if (anime.nextAiringEpisode) await connection();
  return <TicketStub stub={detailStub(anime)} className="lg:w-44" />;
}

function Facts({ anime }: { anime: AnimeDetail }) {
  const facts: [string, string | number | null | undefined][] = [
    ["AniList score", anime.averageScore && `${anime.averageScore}%`],
    ["Format", anime.format && humanize(anime.format)],
    ["Status", anime.status && humanize(anime.status)],
    ["Episodes", anime.episodes],
    ["Episode length", anime.duration && `${anime.duration} min`],
    [
      "Season",
      anime.season &&
        anime.seasonYear &&
        `${humanize(anime.season)} ${anime.seasonYear}`,
    ],
    ["Studio", anime.studios.nodes.map((studio) => studio.name).join(", ")],
    ["Source", anime.source && humanize(anime.source)],
    ["On lists", anime.popularity?.toLocaleString("en-US")],
  ];
  return (
    <dl className="grid grid-cols-2 content-start gap-4 text-sm md:grid-cols-1">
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

function Characters({ edges }: Pick<AnimeDetail["characters"], "edges">) {
  if (edges.length === 0) return null;
  return (
    <section className="mt-14">
      <h2 className="mb-5 font-display text-2xl font-bold">Characters</h2>
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {edges.map(({ node, role, voiceActors }) => (
          <li
            key={node.id}
            className="flex overflow-hidden rounded-lg bg-panel"
          >
            <CutImage
              src={node.image.large}
              sizes="80px"
              className="h-28 w-20"
            />
            <div className="min-w-0 self-center py-3 pr-4 pl-2">
              <p className="font-semibold">{node.name.full}</p>
              <p className="text-sm text-muted">{humanize(role)}</p>
              {voiceActors[0] && (
                <p className="text-sm text-muted">
                  Voiced by {voiceActors[0].name.full}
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
        <div className="relative -mt-20 h-72 rounded-lg border border-ink bg-panel sm:-mt-28 sm:h-80" />
      </div>
    </div>
  );
}
