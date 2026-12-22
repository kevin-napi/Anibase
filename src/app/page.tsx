import Image from "next/image";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { AnimeCard, CARD_GRID } from "@/components/anime-card";
import { LoadError } from "@/components/load-error";
import { getHomeLists, type HomeLists } from "@/lib/anilist";
import {
  displayTitle,
  humanize,
  plainDescription,
  timeUntil,
} from "@/lib/format";
import type { AnimeSummary } from "@/lib/types";

export default function HomePage() {
  return (
    <Suspense fallback={<HomeSkeleton />}>
      <Home />
    </Suspense>
  );
}

async function Home() {
  // Render per request so builds never depend on AniList being up.
  await connection();

  let lists: HomeLists;
  try {
    lists = await getHomeLists();
  } catch (error) {
    console.error(error);
    return <LoadError />;
  }
  const [featured, ...trending] = lists.trending;

  return (
    <>
      {featured && <Hero anime={featured} />}
      <div className="mx-auto max-w-7xl space-y-14 px-4 pt-12 sm:px-6">
        <Section
          id="trending"
          title="Trending now"
          anime={trending}
          meta={scoreMeta}
        />
        <Section
          id="airing"
          title="Airing this season"
          anime={lists.airing}
          meta={airingMeta}
        />
        <Section
          id="upcoming"
          title="Coming next season"
          anime={lists.upcoming}
          meta={upcomingMeta}
        />
      </div>
    </>
  );
}

function scoreMeta({ averageScore, format }: AnimeSummary) {
  return [averageScore && `${averageScore}%`, format && humanize(format)]
    .filter(Boolean)
    .join(", ");
}

function airingMeta(anime: AnimeSummary) {
  const next = anime.nextAiringEpisode;
  const wait = next && timeUntil(next.airingAt);
  return wait ? `Episode ${next.episode} in ${wait}` : scoreMeta(anime);
}

function upcomingMeta({ season, seasonYear }: AnimeSummary) {
  return season && seasonYear ? `${humanize(season)} ${seasonYear}` : "";
}

function Hero({ anime }: { anime: AnimeSummary }) {
  return (
    <section className="relative isolate overflow-hidden">
      {anime.bannerImage && (
        <Image
          src={anime.bannerImage}
          alt=""
          fill
          preload
          sizes="100vw"
          className="-z-20 object-cover"
        />
      )}
      <div className="absolute inset-0 -z-10 bg-linear-to-t from-ink via-ink/85 to-ink/50" />
      <div className="mx-auto max-w-7xl px-4 pt-32 pb-10 sm:px-6 sm:pt-48">
        <p className="font-semibold text-accent">Top trending anime</p>
        <h1 className="mt-2 max-w-3xl font-display text-4xl font-extrabold text-balance sm:text-6xl">
          {displayTitle(anime.title)}
        </h1>
        <p className="mt-4 line-clamp-3 max-w-2xl text-paper/90">
          {plainDescription(anime.description)}
        </p>
        <Link
          href={`/anime/${anime.id}`}
          className="mt-6 inline-block rounded-md bg-accent px-5 py-2.5 font-semibold text-ink hover:bg-paper"
        >
          View details
        </Link>
      </div>
    </section>
  );
}

function Section({
  id,
  title,
  anime,
  meta,
}: {
  id: string;
  title: string;
  anime: AnimeSummary[];
  meta: (anime: AnimeSummary) => string;
}) {
  return (
    <section id={id} className="scroll-mt-6">
      <h2 className="mb-5 font-display text-2xl font-bold">{title}</h2>
      {anime.length === 0 ? (
        <p className="text-muted">Nothing listed yet.</p>
      ) : (
        <div className={CARD_GRID}>
          {anime.map((item) => (
            <AnimeCard key={item.id} {...cardProps(item)} meta={meta(item)} />
          ))}
        </div>
      )}
    </section>
  );
}

function cardProps({ id, title, coverImage }: AnimeSummary) {
  return { id, title, coverImage };
}

function HomeSkeleton() {
  return (
    <div role="status" className="animate-pulse">
      <span className="sr-only">Loading anime</span>
      <div className="h-96 bg-panel" />
      <div className={`mx-auto max-w-7xl px-4 pt-12 sm:px-6 ${CARD_GRID}`}>
        {Array.from({ length: 12 }, (_, i) => (
          <div key={i} className="aspect-[2/3] rounded-md bg-panel" />
        ))}
      </div>
    </div>
  );
}
