import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { CharacterCard, rarityStyle } from "@/components/character-card";
import { LoadError } from "@/components/load-error";
import { getRankedCharacters } from "@/lib/anilist";
import { getCurrentUser } from "@/lib/auth";
import { displayTitle } from "@/lib/format";
import {
  parseLineup,
  RANKED_RARITIES,
  RARITY_INFO,
  type Candidate,
  type RankedRarity,
} from "@/lib/loot";
import { getFoundCharacters } from "@/lib/loot-data";
import type { Title } from "@/lib/types";

export const metadata: Metadata = {
  title: "The lineup",
  robots: { index: false, follow: false },
};

type Props = Pick<PageProps<"/lineup">, "searchParams">;

function lineupHref(rarity: RankedRarity, page: number, showAll: boolean) {
  const params = new URLSearchParams({ rarity });
  if (page > 1) params.set("page", String(page));
  if (showAll) params.set("show", "all");
  return `/lineup?${params}`;
}

export default function LineupPage({ searchParams }: Props) {
  return (
    <div className="mx-auto max-w-7xl px-4 pt-10 sm:px-6">
      <h1 className="font-display text-4xl font-extrabold">The lineup</h1>
      <p className="mt-3 max-w-prose">
        The most popular characters in the daily box. Anyone you haven&apos;t
        found yet stays a mystery, but we&apos;ll tell you where they&apos;re
        from.
      </p>
      <Suspense>
        <Lineup searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Lineup({ searchParams }: Props) {
  const params = await searchParams;
  const { rarity, page, pages, rankPage } = parseLineup(params);
  const showAll = params.show === "all";
  await connection();
  const { who, chance } = RARITY_INFO[rarity];

  return (
    <div style={rarityStyle(rarity)}>
      <nav aria-label="Rarities" className="mt-6 flex flex-wrap gap-2">
        {RANKED_RARITIES.map((key) => (
          <Link
            key={key}
            href={lineupHref(key, 1, showAll)}
            aria-current={key === rarity ? "page" : undefined}
            style={rarityStyle(key)}
            className="rounded-full bg-panel px-4 py-1.5 font-semibold text-accent-ink hover:bg-accent hover:text-ink aria-[current]:bg-accent aria-[current]:text-ink"
          >
            {RARITY_INFO[key].label}
          </Link>
        ))}
      </nav>
      <div className="mt-6 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <p className="text-muted">
          {who}, {chance / 10}% chance per card
        </p>
        <Link
          href={lineupHref(rarity, page, !showAll)}
          className="rounded-md border border-line px-4 py-2 font-semibold hover:border-accent hover:text-accent-ink"
        >
          {showAll ? "Hide who I haven't found" : "Spoil it, show everyone"}
        </Link>
      </div>
      <Suspense
        key={rankPage}
        fallback={
          <div
            role="status"
            className="mt-6 h-96 animate-pulse rounded-lg bg-panel"
          >
            <span className="sr-only">Loading characters</span>
          </div>
        }
      >
        <Characters rarity={rarity} rankPage={rankPage} showAll={showAll} />
      </Suspense>
      {pages > 1 && (
        <nav
          aria-label="Pages"
          className="mt-8 flex items-center justify-center gap-6"
        >
          {page > 1 && (
            <Link
              className="underline"
              href={lineupHref(rarity, page - 1, showAll)}
            >
              Previous
            </Link>
          )}
          <span className="text-muted">
            Page {page} of {pages}
          </span>
          {page < pages && (
            <Link
              className="underline"
              href={lineupHref(rarity, page + 1, showAll)}
            >
              Next
            </Link>
          )}
        </nav>
      )}
      <p className="mt-10 max-w-prose text-sm text-muted">
        Balcony and Standing Room are everyone else in anime and manga, far too
        many to list here.
      </p>
    </div>
  );
}

async function Characters({
  rarity,
  rankPage,
  showAll,
}: {
  rarity: RankedRarity;
  rankPage: number;
  showAll: boolean;
}) {
  const user = await getCurrentUser();
  let characters: Candidate[];
  let found = new Set<number>();
  try {
    characters = await getRankedCharacters(rankPage);
    if (user) {
      found = await getFoundCharacters(
        user.id,
        characters.map(({ id }) => id),
      );
    }
  } catch (error) {
    console.error(error);
    return <LoadError />;
  }

  return (
    <>
      <p className="mt-6 font-semibold">
        {user ? (
          `You've found ${found.size} of the ${characters.length} on this page.`
        ) : (
          <Link
            href="/sign-in?next=/box"
            className="underline hover:text-accent-ink"
          >
            Sign in to start finding them
          </Link>
        )}
      </p>
      <ul className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4 lg:grid-cols-6">
        {characters.map(({ id, name, image, series }, index) => (
          // Hidden names stay out of the page entirely, even its source.
          <li key={index}>
            {found.has(id) ? (
              <CharacterCard card={{ id, name, image, series, rarity }} />
            ) : showAll ? (
              <div className="h-full opacity-60 transition-opacity focus-within:opacity-100 hover:opacity-100">
                <CharacterCard card={{ id, name, image, series, rarity }} />
              </div>
            ) : (
              <MysteryCard series={series} />
            )}
          </li>
        ))}
      </ul>
    </>
  );
}

/** A face-down ticket that only gives away the series. */
function MysteryCard({ series }: { series: Title }) {
  return (
    <article className="ticket-tall paper-shadow flex h-full flex-col">
      <div
        aria-hidden
        className="ticket-body grid aspect-[3/4] place-items-center rounded-t-lg bg-panel"
      >
        <span className="grid size-20 -rotate-6 place-items-center bg-accent font-display text-5xl font-black text-ink [clip-path:polygon(6%_4%,94%_0,100%_90%,10%_100%,0_52%)]">
          ?
        </span>
      </div>
      <div className="ticket-stub flex-1 rounded-b-lg border-t-2 border-dashed border-ink/35 bg-panel px-3 py-3">
        <h3 className="text-xs font-semibold text-accent-ink">
          Not found yet, from
        </h3>
        <p className="mt-0.5 line-clamp-2 leading-tight font-semibold">
          {displayTitle(series)}
        </p>
      </div>
    </article>
  );
}
