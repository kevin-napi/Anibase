import type { Metadata } from "next";
import Link from "next/link";
import { redirect, unstable_rethrow } from "next/navigation";
import { Suspense } from "react";
import { CharacterCard, rarityStyle } from "@/components/character-card";
import { DailyBox } from "@/components/daily-box";
import { StreakStrip } from "@/components/streak";
import { TestBoxes } from "@/components/test-boxes";
import { TradeIn } from "@/components/trade-in";
import { MAX_IDS } from "@/lib/anilist";
import { getCurrentUser } from "@/lib/auth";
import { timeUntil } from "@/lib/format";
import {
  boxDay,
  nextBoxAt,
  RARITIES,
  RARITY_INFO,
  type Rarity,
} from "@/lib/loot";
import {
  canOpenTestBoxes,
  countTradeable,
  getBox,
  getCollectionCounts,
  getCollectionPage,
  getPullCounts,
  getStreak,
  hasOpenedBox,
} from "@/lib/loot-data";

export const metadata: Metadata = { title: "Daily box" };

export default function BoxPage({ searchParams }: PageProps<"/box">) {
  return (
    <div className="mx-auto max-w-7xl px-4 pt-10 sm:px-6">
      <h1 className="font-display text-4xl font-extrabold">Daily box</h1>
      <Suspense>
        <Box searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

/** Null instead of an error, so AniList being down only hides the pictures. */
async function orNull<T>(load: Promise<T>): Promise<T | null> {
  try {
    return await load;
  } catch (error) {
    unstable_rethrow(error); // Next.js signals prerendering with errors.
    console.error(error);
    return null;
  }
}

async function Box({ searchParams }: Pick<PageProps<"/box">, "searchParams">) {
  const params = await searchParams;
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in?next=/box");

  const now = new Date();
  const day = boxDay(now);
  const [counts, streak, tradeable, isOpened] = await Promise.all([
    getCollectionCounts(user.id),
    getStreak(user.id, day),
    countTradeable(user.id),
    hasOpenedBox(user.id, day),
  ]);
  const total = RARITIES.reduce((sum, key) => sum + (counts[key] ?? 0), 0);
  const lastPage = Math.max(1, Math.ceil(total / MAX_IDS));
  const requested = Math.trunc(Number(params.page)) || 1;
  const page = Math.min(Math.max(requested, 1), lastPage);

  // Wrapped, to tell "couldn't load" apart from "not opened yet".
  const [today, collection] = await Promise.all([
    orNull(getBox(user.id, day).then((cards) => ({ cards }))),
    orNull(getCollectionPage(user.id, page)),
  ]);

  return (
    <>
      <StreakStrip streak={streak} isOpened={isOpened} />
      <div className="mt-8">
        {today ? (
          <DailyBox
            key={`${user.id} ${day}`}
            opened={today.cards}
            isDouble={streak.isDoubleToday}
            nextBoxIn={timeUntil(nextBoxAt(now), now.getTime()) ?? "a moment"}
          />
        ) : (
          <p role="alert">
            Today&apos;s cards aren&apos;t loading right now. They&apos;re safe;
            try again in a minute.
          </p>
        )}
      </div>

      {isOpened && <TradeIn key={user.id} available={tradeable} />}

      {canOpenTestBoxes && isOpened && (
        <TestBoxes pulls={await getPullCounts(user.id)} />
      )}

      <section className="mt-14">
        <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
          <h2 className="font-display text-2xl font-bold">Your collection</h2>
          <p className="flex flex-wrap gap-x-6 gap-y-1">
            <Link href="/lineup" className="underline hover:text-accent-ink">
              See who you can get
            </Link>
            <Link
              href="/characters"
              className="underline hover:text-accent-ink"
            >
              Browse all characters
            </Link>
          </p>
        </div>
        <Rarities counts={counts} />
        {!collection ? (
          <p role="alert" className="mt-6">
            Your characters aren&apos;t loading right now. They&apos;re safe;
            try again in a minute.
          </p>
        ) : collection.length === 0 ? (
          <p className="mt-6">
            Nobody yet. Open today&apos;s box to meet your first characters.
          </p>
        ) : (
          <ul className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-4 lg:grid-cols-6">
            {collection.map(({ copies, ...card }) => (
              <li key={card.id}>
                <CharacterCard card={card} copies={copies} />
              </li>
            ))}
          </ul>
        )}
        {lastPage > 1 && (
          <nav
            aria-label="Pages"
            className="mt-8 flex items-center justify-center gap-6"
          >
            {page > 1 && (
              <Link className="underline" href={`/box?page=${page - 1}`}>
                Previous
              </Link>
            )}
            <span className="text-muted">
              Page {page} of {lastPage}
            </span>
            {page < lastPage && (
              <Link className="underline" href={`/box?page=${page + 1}`}>
                Next
              </Link>
            )}
          </nav>
        )}
      </section>
    </>
  );
}

function Rarities({ counts }: { counts: Partial<Record<Rarity, number>> }) {
  return (
    <ul className="mt-4 grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3 lg:grid-cols-5">
      {RARITIES.toReversed().map((rarity) => {
        const { label, who, chance } = RARITY_INFO[rarity];
        return (
          <li
            key={rarity}
            style={rarityStyle(rarity)}
            className="border-t-4 border-accent pt-2"
          >
            <p className="font-semibold text-accent-ink">{label}</p>
            <p className="font-display text-2xl font-extrabold">
              {counts[rarity] ?? 0}
            </p>
            <p className="text-sm text-muted">
              {who}, {chance / 10}% chance
            </p>
          </li>
        );
      })}
    </ul>
  );
}
