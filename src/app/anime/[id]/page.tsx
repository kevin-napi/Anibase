import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AnimeCard, CARD_GRID } from "@/components/anime-card";
import { ListPanel } from "@/components/list-panel";
import { LoadError } from "@/components/load-error";
import { getAnime } from "@/lib/anilist";
import { displayTitle, humanize, plainDescription } from "@/lib/format";
import { GENRES, searchHref } from "@/lib/search";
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
    <article>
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
        <div className="grid gap-x-10 gap-y-8 md:grid-cols-[220px_1fr] md:grid-rows-[auto_1fr]">
          <div className="relative -mt-24 aspect-[2/3] w-36 overflow-hidden rounded-md bg-panel md:w-full">
            {anime.coverImage.extraLarge && (
              <Image
                src={anime.coverImage.extraLarge}
                alt={`${title} cover art`}
                fill
                sizes="220px"
                className="object-cover"
              />
            )}
          </div>

          <div className="md:col-start-2 md:row-span-2 md:row-start-1 md:pt-8">
            <h1 className="font-display text-4xl font-extrabold text-balance sm:text-5xl">
              {title}
            </h1>
            {anime.title.romaji && anime.title.romaji !== title && (
              <p className="mt-2 text-muted">{anime.title.romaji}</p>
            )}
            {anime.genres.length > 0 && (
              <ul className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-accent">
                {GENRES.filter((genre) => anime.genres.includes(genre)).map(
                  (genre) => (
                    <li key={genre}>
                      <Link
                        href={searchHref({ genre })}
                        className="hover:underline"
                      >
                        {genre}
                      </Link>
                    </li>
                  ),
                )}
              </ul>
            )}
            <Suspense fallback={<div className="mt-6 h-40" />}>
              <ListPanel animeId={anime.id} episodes={anime.episodes} />
            </Suspense>
            <p className="mt-6 max-w-prose leading-relaxed whitespace-pre-line">
              {plainDescription(anime.description) || "No synopsis yet."}
            </p>
            <div className="mt-6 flex flex-wrap gap-x-6 gap-y-2">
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
                  id={node.id}
                  title={node.title}
                  coverImage={node.coverImage}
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
    <dl className="grid grid-cols-2 content-start gap-4 text-sm md:col-start-1 md:grid-cols-1">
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
          <li key={node.id} className="flex gap-4">
            <div className="relative h-24 w-16 shrink-0 overflow-hidden rounded-md bg-panel">
              {node.image.large && (
                <Image
                  src={node.image.large}
                  alt=""
                  fill
                  sizes="64px"
                  className="object-cover"
                />
              )}
            </div>
            <div className="min-w-0 self-center">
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
      <div className="mx-auto max-w-7xl px-4 pt-8 sm:px-6">
        <div className="h-12 max-w-xl rounded-md bg-panel" />
        <div className="mt-6 h-40 max-w-prose rounded-md bg-panel" />
      </div>
    </div>
  );
}
