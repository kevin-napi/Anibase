import Image from "next/image";
import { connection } from "next/server";
import { Suspense, type ReactNode } from "react";
import { AnimeCard, CARD_GRID } from "@/components/anime-card";
import { AnimeTicket } from "@/components/anime-ticket";
import { LoadError } from "@/components/load-error";
import { Masthead } from "@/components/masthead";
import { Welcome } from "@/components/welcome";
import { CutImage, TICKET, TicketBody, TicketStub } from "@/components/ticket";
import Link from "@/components/quiet-link";
import { accentStyle } from "@/lib/accent";
import { getHomeData, type HomeData } from "@/lib/anilist";
import {
  currentSeason,
  displayTitle,
  humanize,
  nextSeason,
  plainDescription,
  scoreSummary,
} from "@/lib/format";
import { searchHref } from "@/lib/search";
import { smallCover } from "@/lib/image-sizes";
import type { AnimeSummary } from "@/lib/types";
import { loadWelcome } from "@/lib/welcome-data";

const TICKET_GRID = "grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3";

const seasonName = ({ season, year }: ReturnType<typeof currentSeason>) =>
  `${humanize(season)} ${year}`;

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
  let data: HomeData;
  try {
    data = await getHomeData();
  } catch (error) {
    console.error(error);
    return <LoadError />;
  }
  const [featured, ...others] = data.trending;
  const current = currentSeason(now);
  const next = nextSeason(current);
  const { popular } = data;

  return (
    <>
      <Masthead spotlight={data.spotlight} />
      <div className="relative mx-auto -mt-14 max-w-7xl space-y-16 px-4 sm:-mt-20 sm:px-6">
        <Suspense>
          <Welcome welcomed={welcome} />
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
        <Section
          title="This season"
          href={searchHref(current)}
          isEmpty={!data.season.length}
        >
          <Seasons current={current} />
          <div className={TICKET_GRID}>
            {data.season.map((anime) => (
              <AnimeTicket
                key={anime.id}
                anime={anime}
                rank={popular.season.indexOf(anime.id) + 1}
                season={seasonName(current)}
              />
            ))}
          </div>
        </Section>
        <Section
          title="Also trending"
          href="/search?sort=trending"
          isEmpty={others.length <= CHART_SIZE}
        >
          <div className={CARD_GRID}>
            {others.slice(CHART_SIZE).map((anime) => (
              <AnimeCard
                key={anime.id}
                anime={anime}
                meta={scoreSummary(anime)}
              />
            ))}
          </div>
        </Section>
        <Section
          title="Coming next season"
          href={searchHref(next)}
          isEmpty={!data.upcoming.length}
        >
          <div className={TICKET_GRID}>
            {data.upcoming.map((anime) => (
              <AnimeTicket
                key={anime.id}
                anime={anime}
                rank={popular.upcoming.indexOf(anime.id) + 1}
                season={seasonName(next)}
              />
            ))}
          </div>
        </Section>
      </div>
    </>
  );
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
            bottom: scoreSummary(anime),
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
            <p className="mt-1 text-sm text-muted">{scoreSummary(item)}</p>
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

type AnimeSeason = ReturnType<typeof currentSeason>;

/** Jump to the last few seasons, this one or the next. */
function Seasons({ current }: { current: AnimeSeason }) {
  const seasons = [nextSeason({ ...current, year: current.year - 1 })];
  while (seasons.length < 5) seasons.push(nextSeason(seasons.at(-1)!));
  return (
    <nav aria-label="Seasons" className="mb-6 flex flex-wrap gap-2">
      {seasons.map((season) => {
        const isCurrent =
          season.season === current.season && season.year === current.year;
        return (
          <Link
            key={season.season + season.year}
            href={searchHref(season)}
            className={`rounded-full px-4 py-1.5 text-sm font-semibold hover:bg-fg hover:text-page ${isCurrent ? "bg-accent text-ink" : "bg-panel"}`}
          >
            {seasonName(season)}
          </Link>
        );
      })}
    </nav>
  );
}

function Section({
  title,
  href,
  isEmpty,
  children,
}: {
  title: string;
  /** Where to see more of the same. */
  href: string;
  isEmpty: boolean;
  children: ReactNode;
}) {
  return (
    <section>
      <div className="mb-5 flex flex-wrap items-baseline justify-between gap-x-6">
        <h2 className="font-display text-3xl font-extrabold">{title}</h2>
        <Link
          href={href}
          className="font-semibold underline hover:text-accent-ink"
        >
          See all
        </Link>
      </div>
      {isEmpty ? <p className="text-muted">Nothing listed yet.</p> : children}
    </section>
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
