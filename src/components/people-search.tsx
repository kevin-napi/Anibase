import Form from "next/form";
import Image from "next/image";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { MAX_PEOPLE_PAGE, type PeopleResults } from "@/lib/anilist";
import type { Person } from "@/lib/types";
import { PageNumber } from "./page-links";

const GRID = "grid grid-cols-2 gap-4 sm:grid-cols-4 lg:grid-cols-6";

type Props = {
  title: string;
  /** Where this search lives, and where each person's page does. */
  path: string;
  personPath: string;
  load: (q: string | undefined, page: number) => Promise<PeopleResults>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

/** A name search over characters, voice actors or companies. */
export function PeopleSearch(props: Props) {
  return (
    <div className="mx-auto max-w-7xl px-4 pt-10 sm:px-6">
      <h1 className="font-display text-4xl font-extrabold">{props.title}</h1>
      <Suspense>
        <Search {...props} />
      </Suspense>
    </div>
  );
}

async function Search(props: Props) {
  const params = await props.searchParams;
  await connection();
  const q = String(params.q ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 100);
  const requested = Math.trunc(Number(params.page)) || 1;
  const page = Math.min(Math.max(requested, 1), MAX_PEOPLE_PAGE);
  return (
    <>
      <Form key={q} action={props.path} className="mt-6 flex gap-3">
        <input
          type="search"
          name="q"
          defaultValue={q}
          maxLength={100}
          aria-label="Name"
          placeholder="Search by name"
          className="min-w-0 flex-1 rounded-md border border-line bg-panel px-4 py-2.5 placeholder:text-muted"
        />
        <button className="rounded-md bg-accent px-5 py-2.5 font-semibold text-ink hover:bg-fg hover:text-page">
          Search
        </button>
      </Form>
      <Suspense key={`${q} ${page}`} fallback={<ResultsSkeleton />}>
        <Results {...props} q={q} page={page} />
      </Suspense>
    </>
  );
}

async function Results({
  path,
  personPath,
  load,
  q,
  page,
}: Props & { q: string; page: number }) {
  let results: PeopleResults;
  try {
    results = await load(q.toLowerCase() || undefined, page);
  } catch (error) {
    console.error(error);
    return (
      <p className="mt-10">
        Search isn&apos;t responding right now. Wait a minute, then try again.
      </p>
    );
  }

  const pageHref = (number: number) =>
    `${path}?${new URLSearchParams({ ...(q && { q }), page: String(number) })}`;
  const { people, hasNextPage } = results;
  return (
    <section aria-label="Results" className="mt-10">
      {people.length === 0 ? (
        <p>Nothing matches that name. Check the spelling, or try part of it.</p>
      ) : (
        <ul className={GRID}>
          {people.map(({ note, ...person }) => (
            <li key={person.id}>
              <PersonCard
                person={person}
                href={`${personPath}/${person.id}`}
                note={note}
              />
            </li>
          ))}
        </ul>
      )}
      {(page > 1 || hasNextPage) && (
        <nav
          aria-label="Pages"
          className="mt-10 flex items-center justify-center gap-6"
        >
          {page > 1 && (
            <Link className="underline" href={pageHref(page - 1)}>
              Previous
            </Link>
          )}
          <PageNumber page={page} isLast={!hasNextPage && people.length > 0} />
          {hasNextPage && (
            <Link className="underline" href={pageHref(page + 1)}>
              Next
            </Link>
          )}
        </nav>
      )}
    </section>
  );
}

export function PersonCard({
  person,
  href,
  note,
}: {
  person: Person;
  href: string;
  note?: string;
}) {
  return (
    <Link href={href} className="group block">
      <div className="relative aspect-[3/4] overflow-hidden rounded-lg bg-panel shadow-[0_3px_0_var(--color-line)] transition duration-300 group-hover:-translate-y-1 group-hover:-rotate-1 group-hover:shadow-[0_7px_0_var(--color-accent)]">
        {person.image && (
          <Image
            src={person.image}
            alt=""
            fill
            sizes="(min-width: 1024px) 200px, (min-width: 640px) 25vw, 45vw"
            className="object-cover"
          />
        )}
      </div>
      <h3 className="mt-2 line-clamp-2 text-sm font-semibold group-hover:text-accent-ink">
        {person.name}
      </h3>
      {note && <p className="mt-0.5 line-clamp-2 text-sm text-muted">{note}</p>}
    </Link>
  );
}

export const PEOPLE_GRID = GRID;

function ResultsSkeleton() {
  return (
    <div role="status" className={`mt-10 animate-pulse ${GRID}`}>
      <span className="sr-only">Loading results</span>
      {Array.from({ length: 12 }, (_, i) => (
        <div key={i} className="aspect-[3/4] rounded-md bg-panel" />
      ))}
    </div>
  );
}
