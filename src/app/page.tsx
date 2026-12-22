import Image from "next/image";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense, type ReactNode } from "react";
import { AnimeCard, CARD_GRID } from "@/components/anime-card";
import { AnimeTicket } from "@/components/anime-ticket";
import { LoadError } from "@/components/load-error";
import { Masthead } from "@/components/masthead";
import { accentStyle } from "@/lib/accent";
import { getHomeData, type HomeData } from "@/lib/anilist";
import { displayTitle, plainDescription, scoreSummary } from "@/lib/format";
import { airingStub, premiereStub } from "@/lib/ticket";
import type { AnimeSummary } from "@/lib/types";

const TICKET_GRID = "grid grid-cols-1 gap-6 lg:grid-cols-2";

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

  let data: HomeData;
  try {
    data = await getHomeData();
  } catch (error) {
    console.error(error);
    return <LoadError />;
  }
  const [featured, ...trending] = data.trending;

  return (
    <>
      <Masthead spotlight={data.spotlight} />
      {featured && <Hero anime={featured} />}
      <div className="mx-auto max-w-7xl space-y-14 px-4 pt-12 sm:px-6">
        <Section id="trending" title="Trending now" isEmpty={!trending.length}>
          <div className={CARD_GRID}>
            {trending.map((anime) => (
              <AnimeCard
                key={anime.id}
                anime={anime}
                meta={scoreSummary(anime)}
              />
            ))}
          </div>
        </Section>
        <Section
          id="airing"
          title="Airing this season"
          isEmpty={!data.airing.length}
        >
          <div className={TICKET_GRID}>
            {data.airing.map((anime) => (
              <AnimeTicket
                key={anime.id}
                anime={anime}
                stub={airingStub(anime)}
              />
            ))}
          </div>
        </Section>
        <Section
          id="upcoming"
          title="Coming next season"
          isEmpty={!data.upcoming.length}
        >
          <div className={TICKET_GRID}>
            {data.upcoming.map((anime) => (
              <AnimeTicket
                key={anime.id}
                anime={anime}
                stub={premiereStub(anime)}
              />
            ))}
          </div>
        </Section>
      </div>
    </>
  );
}

function Hero({ anime }: { anime: AnimeSummary }) {
  return (
    <section
      className="relative isolate overflow-hidden"
      style={accentStyle(anime.coverImage.color)}
    >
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
        <h2 className="mt-2 max-w-3xl font-display text-4xl font-extrabold text-balance sm:text-6xl">
          {displayTitle(anime.title)}
        </h2>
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
  isEmpty,
  children,
}: {
  id: string;
  title: string;
  isEmpty: boolean;
  children: ReactNode;
}) {
  return (
    <section id={id} className="scroll-mt-6">
      <h2 className="mb-5 font-display text-2xl font-bold">{title}</h2>
      {isEmpty ? <p className="text-muted">Nothing listed yet.</p> : children}
    </section>
  );
}

function HomeSkeleton() {
  return (
    <div role="status" className="animate-pulse">
      <span className="sr-only">Loading anime</span>
      <div className="h-64 bg-panel" />
      <div className="mt-px h-96 bg-panel" />
      <div className={`mx-auto max-w-7xl px-4 pt-12 sm:px-6 ${CARD_GRID}`}>
        {Array.from({ length: 12 }, (_, i) => (
          <div key={i} className="aspect-[2/3] rounded-md bg-panel" />
        ))}
      </div>
    </div>
  );
}
