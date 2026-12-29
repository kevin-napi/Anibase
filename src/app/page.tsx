import Image from "next/image";
import { connection } from "next/server";
import { Suspense } from "react";
import { AnimeCard, CARD_GRID } from "@/components/anime-card";
import { HomeSection, NothingListed } from "@/components/home-section";
import { LoadError } from "@/components/load-error";
import { Masthead } from "@/components/masthead";
import { RefreshOnReturn } from "@/components/refresh-on-return";
import { ScoreLine } from "@/components/score-line";
import { SeasonPicker } from "@/components/season-picker";
import { SeasonTickets } from "@/components/season-tickets";
import { UndoTear } from "@/components/undo-tear";
import { UpNext } from "@/components/up-next";
import { Welcome } from "@/components/welcome";
import { CutImage, TICKET, TicketBody, TicketStub } from "@/components/ticket";
import Link from "@/components/quiet-link";
import { getCurrentUser } from "@/lib/auth";
import { accentStyle } from "@/lib/accent";
import { getHomeData, type HomeData } from "@/lib/anilist";
import {
  currentSeason,
  displayTitle,
  nextSeason,
  plainDescription,
  outOfTen,
} from "@/lib/format";
import { searchHref } from "@/lib/search";
import { monthOf } from "@/lib/spotlight";
import { getSpotlight } from "@/lib/spotlight-data";
import { smallCover } from "@/lib/image-sizes";
import type { AnimeSummary } from "@/lib/types";
import { loadUpNext } from "@/lib/up-next-data";
import { loadWelcome } from "@/lib/welcome-data";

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

  const now = new Date();
  const welcome = loadWelcome(now);
  const next = loadUpNext(now);
  const current = currentSeason(now);
  const coming = nextSeason(current);
  let data: HomeData;
  try {
    data = await getHomeData(current);
  } catch (error) {
    console.error(error);
    return <LoadError />;
  }
  const spotlight = await getSpotlight(monthOf(now), data.spotlights);
  const [featured, ...others] = data.trending;

  return (
    <UndoTear>
      <Masthead spotlight={spotlight} />
      <Suspense>
        <RefreshForMembers />
      </Suspense>
      <div className="relative mx-auto -mt-14 max-w-7xl space-y-16 px-4 sm:-mt-20 sm:px-6">
        <Suspense>
          <Welcome welcomed={welcome} />
        </Suspense>
        <Suspense>
          <UpNext items={next} />
        </Suspense>
        {featured && (
          <section
            aria-label="Trending now"
            className="grid gap-6 lg:grid-cols-[1fr_22rem]"
          >
            <Featured anime={featured} />
            <Chart anime={others.slice(0, CHART_SIZE)} />
          </section>
        )}
        <SeasonPicker current={current}>
          <SeasonTickets anime={data.season} season={current} />
        </SeasonPicker>
        <HomeSection title="Also trending" href="/search?sort=trending">
          {others.length > CHART_SIZE ? (
            <div className={CARD_GRID}>
              {others.slice(CHART_SIZE).map((anime) => (
                <AnimeCard
                  key={anime.id}
                  anime={anime}
                  meta={<ScoreLine media={anime} />}
                />
              ))}
            </div>
          ) : (
            <NothingListed />
          )}
        </HomeSection>
        <HomeSection title="Coming next season" href={searchHref(coming)}>
          <SeasonTickets anime={data.upcoming} season={coming} />
        </HomeSection>
      </div>
    </UndoTear>
  );
}

/** Only what signed-in people see here can change while they're elsewhere. */
async function RefreshForMembers() {
  return (await getCurrentUser()) && <RefreshOnReturn />;
}

/** The top trending anime: a poster with a ticket pasted over its corner. */
function Featured({ anime }: { anime: AnimeSummary }) {
  const picture = anime.bannerImage ?? anime.coverImage.extraLarge;
  return (
    <article
      className="group relative flex flex-col"
      style={accentStyle(anime.coverImage.color)}
    >
      <div className="relative min-h-56 flex-1 overflow-hidden rounded-xl border-6 border-panel bg-accent sm:min-h-80">
        {picture && (
          <Image
            src={picture}
            alt=""
            fill
            preload
            sizes="(min-width: 1024px) 880px, 100vw"
            className="object-cover transition-transform duration-500 group-hover:scale-105"
          />
        )}
      </div>
      <div className={`${TICKET} -mt-10 ml-4 sm:-mt-20 sm:ml-10`}>
        <TicketBody>
          <div className="min-w-0 flex-1 p-5 sm:p-6">
            <h2 className="line-clamp-2 font-display text-2xl leading-tight font-extrabold text-balance sm:text-3xl">
              <Link
                href={`/anime/${anime.id}`}
                className="group-hover:text-accent-ink after:absolute after:inset-0"
              >
                {displayTitle(anime.title)}
              </Link>
            </h2>
            <p className="mt-2 line-clamp-2 text-sm text-muted">
              {plainDescription(anime.description) || "No synopsis yet."}
            </p>
          </div>
        </TicketBody>
        <TicketStub
          stub={{
            top: "Trending",
            main: "No. 1",
            bottom: anime.averageScore
              ? `Rated ${outOfTen(anime.averageScore)}`
              : "Not rated yet",
          }}
        />
      </div>
    </article>
  );
}

const CHART_SIZE = 4;

/** The runners-up, second place onwards. */
function Chart({ anime }: { anime: AnimeSummary[] }) {
  return (
    <ol start={2} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
      {anime.map((item, index) => (
        <li
          key={item.id}
          style={accentStyle(item.coverImage.color)}
          className="group relative flex h-28 items-center gap-3 overflow-hidden rounded-lg bg-panel pr-4 shadow-[0_3px_0_var(--color-line)]"
        >
          <CutImage
            src={item.coverImage.extraLarge}
            color={item.coverImage.color}
            sizes={smallCover("96px")}
            className="h-full w-24"
          />
          <div className="min-w-0 flex-1">
            <h3 className="line-clamp-2 leading-snug font-semibold">
              <Link
                href={`/anime/${item.id}`}
                className="group-hover:text-accent-ink after:absolute after:inset-0"
              >
                {displayTitle(item.title)}
              </Link>
            </h3>
            <p className="mt-1 text-sm text-muted">
              <ScoreLine media={item} />
            </p>
          </div>
          <span
            aria-hidden
            className="font-display text-5xl font-black text-accent"
          >
            {index + 2}
          </span>
        </li>
      ))}
    </ol>
  );
}

function HomeSkeleton() {
  return (
    <div role="status" className="animate-pulse">
      <span className="sr-only">Loading anime</span>
      <div className="h-96 bg-sky" />
      <div className={`mx-auto max-w-7xl px-4 pt-12 sm:px-6 ${CARD_GRID}`}>
        {Array.from({ length: 12 }, (_, i) => (
          <div key={i} className="aspect-[2/3] rounded-md bg-panel" />
        ))}
      </div>
    </div>
  );
}
