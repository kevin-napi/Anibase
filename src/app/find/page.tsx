import type { Metadata } from "next";
import Link from "next/link";
import { unstable_rethrow } from "next/navigation";
import { connection } from "next/server";
import { Suspense, type ReactNode } from "react";
import { AnimeCard, CARD_GRID } from "@/components/anime-card";
import { CutImage } from "@/components/ticket";
import { UserTiles } from "@/components/user-tiles";
import { searchEverything, type Everything } from "@/lib/anilist";
import type { MediaCard } from "@/lib/browse";
import { scoreSummary } from "@/lib/format";
import { getDb } from "@/db";
import { getCurrentUser } from "@/lib/auth";
import { searchProfiles } from "@/lib/friend-data";
import {
  findHref,
  isSearchable,
  parseQuery,
  placeHref,
  PLACES,
  sectionOrder,
} from "@/lib/search";
import type { MediaKind, Person } from "@/lib/types";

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
      {!q && (
        <p className="mt-4">
          Type a title or a name in the search box at the top of the page, or
          pick where to look around.
        </p>
      )}
      <nav aria-label="Where to search" className="mt-5">
        <ul className="flex flex-wrap gap-2">
          <li>
            <Tab href={q ? findHref(q) : "/find"} isCurrent>
              All
            </Tab>
          </li>
          {PLACES.map((place) => (
            <li key={place.id}>
              <Tab href={placeHref(place, q)}>{place.label}</Tab>
            </li>
          ))}
        </ul>
      </nav>
      {q && (
        <Suspense key={q} fallback={<Skeleton />}>
          <Results q={q} />
        </Suspense>
      )}
    </>
  );
}

/** Our own users, so they still show when AniList doesn't respond. */
async function findUsers(q: string) {
  if (!getDb() || !isSearchable(q)) return { people: [], total: 0 };
  try {
    const viewer = await getCurrentUser();
    return await searchProfiles(q, 1, viewer?.id ?? null, PER_KIND);
  } catch (error) {
    unstable_rethrow(error); // Next.js signals prerendering with errors.
    console.error("Could not search users", error);
    return { people: [], total: 0 };
  }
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
  const [found, users] = await Promise.all([
    searchEverything(q, PER_KIND).catch((error) => {
      console.error(error);
      return null;
    }),
    findUsers(q),
  ]);
  const shown = found ? foundSections(q, found) : [];
  if (users.people.length > 0) {
    shown.push({
      id: "users",
      hasMore: users.total > users.people.length,
      content: <UserTiles people={users.people} />,
    });
  }
  return (
    <>
      {!found && (
        <p className="mt-10">
          Searching everything at once isn&apos;t possible right now. Try again
          in a minute, or pick one of the places above.
        </p>
      )}
      {found && shown.length === 0 && (
        <p className="mt-10">
          Nothing matches this search. Check the spelling, or try part of the
          name.
        </p>
      )}
      {shown.map(({ id, hasMore, content }) => {
        const { label, path } = PLACES.find((place) => place.id === id)!;
        return (
          <section key={id} className="mt-11">
            <div className="mb-4 flex items-baseline justify-between gap-6">
              <h2 className="font-display text-2xl font-bold">{label}</h2>
              {hasMore && (
                <Link
                  href={findHref(q, path)}
                  prefetch={false}
                  className="shrink-0 underline hover:text-accent-ink"
                >
                  See all<span className="sr-only"> {label.toLowerCase()}</span>
                </Link>
              )}
            </div>
            {content}
          </section>
        );
      })}
    </>
  );
}

type FoundSection = {
  id: (typeof PLACES)[number]["id"];
  hasMore: boolean;
  content: ReactNode;
};

/** What AniList found, in the order to show it. */
function foundSections(q: string, found: Everything): FoundSection[] {
  const { anime, manga, characters, voices, companies } = found;
  const titles = ({ title }: MediaCard) =>
    [title.english, title.romaji].filter((name) => name !== null);
  const order = sectionOrder(q, {
    anime: anime.items.flatMap(titles),
    manga: manga.items.flatMap(titles),
    characters: characters.items.map(({ name }) => name),
    voices: voices.items.map(({ name }) => name),
    companies: companies.items.map(({ name }) => name),
  });
  const content = {
    anime: <MediaCards kind="anime" items={anime.items} />,
    manga: <MediaCards kind="manga" items={manga.items} />,
    characters: <People path="/character" people={characters.items} />,
    voices: <People path="/voice-actor" people={voices.items} />,
    companies: <People path="/company" people={companies.items} />,
  };
  return order
    .filter((id) => found[id].items.length > 0)
    .map((id) => ({
      id,
      hasMore: found[id].hasMore,
      content: content[id],
    }));
}

type MediaCardsProps = { kind: MediaKind; items: MediaCard[] };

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
