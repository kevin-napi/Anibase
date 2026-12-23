import type { Metadata } from "next";
import Form from "next/form";
import { connection } from "next/server";
import { Suspense } from "react";
import { PageLinks } from "@/components/page-links";
import { UserTiles } from "@/components/user-tiles";
import { getDb } from "@/db";
import { getCurrentUser } from "@/lib/auth";
import {
  MAX_USER_PAGE,
  searchProfiles,
  USERS_PER_PAGE,
} from "@/lib/friend-data";
import { findHref, isSearchable, MAX_QUERY, parseQuery } from "@/lib/search";

type Props = PageProps<"/users">;

export const metadata: Metadata = {
  title: "Users",
  robots: { index: false, follow: false },
};

export default function UsersPage({ searchParams }: Props) {
  return (
    <div className="mx-auto max-w-7xl px-4 pt-10 sm:px-6">
      <h1 className="font-display text-4xl font-extrabold">Users</h1>
      <Suspense>
        <Search searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Search({ searchParams }: Pick<Props, "searchParams">) {
  const params = await searchParams;
  await connection();
  const q = parseQuery(params.q);
  const requested = Math.trunc(Number(params.page)) || 1;
  const page = Math.min(Math.max(requested, 1), MAX_USER_PAGE);
  return (
    <>
      <Form key={q} action="/users" className="mt-6 flex gap-3">
        <input
          type="search"
          name="q"
          defaultValue={q}
          maxLength={MAX_QUERY}
          aria-label="Name or username"
          placeholder="Search by name or username"
          className="min-w-0 flex-1 rounded-md border border-line bg-panel px-4 py-2.5 placeholder:text-muted"
        />
        <button className="rounded-md bg-accent px-5 py-2.5 font-semibold text-ink hover:bg-fg hover:text-page">
          Search
        </button>
      </Form>
      <div className="mt-10">
        <Results q={q} page={page} />
      </div>
    </>
  );
}

async function Results({ q, page }: { q: string; page: number }) {
  if (!q) {
    return (
      <p>Type a name to find people on Anibase who have a public profile.</p>
    );
  }
  if (!isSearchable(q)) return <p>Type at least two letters.</p>;
  if (!getDb()) return <p>Accounts aren&apos;t set up here.</p>;
  const user = await getCurrentUser();
  const { people, total } = await searchProfiles(q, page, user?.id ?? null);
  if (people.length === 0) {
    return (
      <p>
        Nobody with a public profile matches that name. Check the spelling, or
        try part of it.
      </p>
    );
  }
  const lastPage = Math.ceil(total / USERS_PER_PAGE);
  return (
    <>
      <UserTiles people={people} />
      <div className="mt-10">
        <PageLinks
          page={page}
          lastPage={Math.min(lastPage, MAX_USER_PAGE)}
          href={(number) => `${findHref(q, "/users")}&page=${number}`}
        />
      </div>
    </>
  );
}
