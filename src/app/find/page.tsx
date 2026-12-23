import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense, type ReactNode } from "react";
import { AnimeCard, CARD_GRID } from "@/components/anime-card";
import { CutImage } from "@/components/ticket";
import { searchEverything, type Everything } from "@/lib/anilist";
import { scoreSummary } from "@/lib/format";
import { findHref, parseQuery, PLACES, sectionOrder } from "@/lib/search";
import type { AnimeSummary, MediaKind, Person } from "@/lib/types";

export const metadata: Metadata = {
  title: "Search",
  // Every search is a URL; keep crawlers from spending our AniList rate limit
  // on them.
  robots: { index: false, follow: false },
};

/** One row on wide screens. */
const PER_KIND = 6;

export default function FindPage({ searchParams }: PageProps<"/find">) {
  return (
    <div className="mx-auto max-w-7xl px-4 pt-10 sm:px-6">
      <Suspense fallback={<Skeleton />}>
        <Find searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Find({
  searchParams,
}: Pick<PageProps<"/find">, "searchParams">) {
  const q = parseQuery((await searchParams).q);
  await connection();
  return (
    <>
      <h1 className="font-display text-4xl font-extrabold wrap-anywhere">
        {q ? <>Results for “{q}”</> : "Search"}
      </h1>
      {q ? (
        <>
          <nav aria-label="Where to search" className="mt-5">
            <ul className="flex flex-wrap gap-2">
              <li>
                <Tab href={findHref(q)} isCurrent>
                  Everything
                </Tab>
              </li>
              {PLACES.map(({ id, label, path }) => (
                <li key={id}>
                  <Tab href={findHref(q, path)}>{label}</Tab>
                </li>
              ))}
            </ul>
          </nav>
          <Suspense key={q} fallback={<Skeleton />}>
            <Results q={q} />
          </Suspense>
        </>
      ) : (
        <p className="mt-6">
          Type a title or a name in the search box at the top of the page.
        </p>
      )}
    </>
  );
}

type TabProps = { href: string; isCurrent?: boolean; children: ReactNode };

function Tab({ href, isCurrent, children }: TabProps) {
  return (
    <Link
      href={href}
      prefetch={false}
      aria-current={isCurrent && "page"}
      className="block rounded-full bg-panel px-4 py-2 font-semibold hover:text-accent-ink aria-[current]:bg-accent aria-[current]:text-ink"
    >
      {children}
    </Link>
  );
}

async function Results({ q }: { q: string }) {
  let found: Everything;
  try {
    found = await searchEverything(q, PER_KIND);
  } catch (error) {
    console.error(error);
    return (
      <p className="mt-10">
        Search isn&apos;t responding right now. Wait a minute, then try again.
      </p>
    );
  }

  const { anime, manga, characters, voices } = found;
  const titles = ({ title }: AnimeSummary) =>
    [title.english, title.romaji].filter((name) => name !== null);
  const order = sectionOrder(q, {
    anime: anime.items.flatMap(titles),
    manga: manga.items.flatMap(titles),
    characters: characters.items.map(({ name }) => name),
    voices: voices.items.map(({ name }) => name),
  });
  const sections = {
    anime: <MediaCards kind="anime" items={anime.items} />,
    manga: <MediaCards kind="manga" items={manga.items} />,
    characters: <People path="/character" people={characters.items} />,
    voices: <People path="/voice-actor" people={voices.items} />,
  };
  const shown = order.filter((section) => found[section].items.length > 0);
  if (shown.length === 0) {
    return (
      <p className="mt-10">
        Nothing matches this search. Check the spelling, or try part of the
        name.
      </p>
    );
  }
  return shown.map((section) => {
    const { label, path } = PLACES.find(({ id }) => id === section)!;
    return (
      <section key={section} className="mt-11">
        <div className="mb-4 flex items-baseline justify-between gap-6">
          <h2 className="font-display text-2xl font-bold">{label}</h2>
          {found[section].hasMore && (
            <Link
              href={findHref(q, path)}
              prefetch={false}
              className="shrink-0 underline hover:text-accent-ink"
            >
              See all<span className="sr-only"> {label.toLowerCase()}</span>
            </Link>
          )}
        </div>
        {sections[section]}
      </section>
    );
  });
}

type MediaCardsProps = { kind: MediaKind; items: AnimeSummary[] };

function MediaCards({ kind, items }: MediaCardsProps) {
  return (
    <div className={CARD_GRID}>
      {items.map((item) => (
        <AnimeCard
          key={item.id}
          anime={item}
          kind={kind}
          meta={[item.seasonYear, scoreSummary(item)]
            .filter(Boolean)
            .join(", ")}
        />
      ))}
    </div>
  );
}

type PeopleProps = {
  /** Where each person's page lives. */
  path: string;
  people: (Person & { note: string })[];
};

function People({ path, people }: PeopleProps) {
  return (
    <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {people.map(({ id, name, image, note }) => (
        <li
          key={id}
          className="group relative flex overflow-hidden rounded-lg bg-panel shadow-[0_3px_0_var(--color-line)]"
        >
          <CutImage src={image} sizes="96px" className="min-h-28 w-24" />
          <div className="min-w-0 flex-1 self-center p-4 pl-3">
            <h3 className="line-clamp-2 font-display text-lg leading-tight font-bold wrap-anywhere">
              <Link
                href={`${path}/${id}`}
                className="after:absolute after:inset-0 group-hover:text-accent-ink"
              >
                {name}
              </Link>
            </h3>
            {note && (
              <p className="mt-1 line-clamp-2 text-sm text-muted">{note}</p>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}

function Skeleton() {
  return (
    <div role="status" className={`mt-11 animate-pulse ${CARD_GRID}`}>
      <span className="sr-only">Loading results</span>
      {Array.from({ length: PER_KIND }, (_, i) => (
        <div key={i} className="aspect-[2/3] rounded-lg bg-panel" />
      ))}
    </div>
  );
}
