import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { notFound, unstable_rethrow } from "next/navigation";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { cache, Suspense } from "react";
import { KindTabs, SectionTabs } from "@/components/list-tabs";
import { PageLinks } from "@/components/page-links";
import { PassportPhoto } from "@/components/passport";
import { SimilarityBar } from "@/components/similarity-bar";
import { SubmitSelect } from "@/components/submit-select";
import { TheirCovers, TheirTable } from "@/components/their-list";
import { getCurrentUser } from "@/lib/auth";
import { getOverlaps } from "@/lib/friend-data";
import { similarity } from "@/lib/friends";
import { getEntries, getListCounts } from "@/lib/list-data";
import { countSection, loadList, orNull } from "@/lib/list-load";
import { chooseListLook } from "@/lib/list-look-actions";
import {
  firstSection,
  LIST_LOOKS,
  LIST_SORTS,
  listHref,
  LOOK_COOKIE,
  parseListView,
  parseLook,
  SORT_LABELS,
  THEIR_SORT_LABELS,
  type ListLook,
} from "@/lib/list-view";
import { parseHandle } from "@/lib/profile";
import { getListOwner, pictureUrl } from "@/lib/profile-data";

type Props = PageProps<"/u/[handle]/list">;

/** Null if they hide their list. Shared by the page and its title. */
const loadOwner = cache(async (param: string) => {
  const handle = parseHandle(param);
  await connection();
  return handle && getListOwner(handle);
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const owner = await loadOwner((await params).handle).catch((error) => {
    unstable_rethrow(error);
    return null;
  });
  return {
    title: owner ? `${owner.name}'s list` : "List",
    robots: { index: false },
  };
}

export default function TheirListPage(props: Props) {
  return (
    <div className="mx-auto max-w-7xl px-4 pt-10 sm:px-6">
      <Suspense
        fallback={
          <div role="status" className="h-96 animate-pulse rounded-lg bg-panel">
            <span className="sr-only">Loading list</span>
          </div>
        }
      >
        <TheirList {...props} />
      </Suspense>
    </div>
  );
}

async function TheirList({ params, searchParams }: Props) {
  const owner = await loadOwner((await params).handle);
  if (!owner) notFound();
  const { userId, handle, name } = owner;
  const query = await searchParams;
  const base = `/u/${handle}/list`;

  // Searching is only for people's own lists: it asks AniList each time.
  let view = parseListView({ ...query, q: undefined });
  if (!query.status) {
    const counts = await getListCounts(userId, view.kind);
    view = { ...view, status: firstSection(counts) };
  }
  const [viewer, look, { counts, page, lastPage, rows, anime }] =
    await Promise.all([
      getCurrentUser(),
      cookies().then((jar) => parseLook(jar.get(LOOK_COOKIE)?.value)),
      loadList(userId, view),
    ]);
  const isOwn = viewer?.id === userId;
  const visitor = isOwn ? null : viewer;
  const [picture, yours, overlap] = await Promise.all([
    orNull(pictureUrl(owner.picture, owner.loginImage)),
    visitor
      ? getEntries(
          visitor.id,
          rows.map((row) => row.mediaId),
        )
      : null,
    visitor
      ? getOverlaps(visitor.id, [userId]).then((all) => all.get(userId))
      : undefined,
  ]);
  const items = rows.flatMap((row) => {
    const media = anime?.get(row.mediaId);
    return media ? [{ ...row, media, yours: yours?.get(row.mediaId) }] : [];
  });
  const missing = rows.length - items.length;
  const shown = {
    kind: view.kind,
    items,
    showStatus: view.status === "all",
    isCompared: yours !== null,
  };

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-5">
        <div className="flex min-w-0 items-center gap-4">
          <PassportPhoto name={name} image={picture} isSmall />
          <div className="min-w-0">
            <h1 className="font-display text-4xl font-extrabold wrap-anywhere">
              {isOwn ? "Your list" : <>{name}&apos;s list</>}
            </h1>
            <p className="mt-2 flex flex-wrap gap-x-5 gap-y-1">
              <Link
                href={`/u/${handle}`}
                className="underline hover:text-accent-ink"
              >
                Back to {isOwn ? "your" : "the"} passport
              </Link>
              {isOwn && (
                <Link href="/list" className="underline hover:text-accent-ink">
                  Change it in My list
                </Link>
              )}
            </p>
            {isOwn && (
              <p className="mt-3 text-muted">This is how others see it.</p>
            )}
          </div>
        </div>
        {overlap && similarity(overlap) !== null && (
          <div className="w-full max-w-xs">
            <SimilarityBar overlap={overlap} handle={handle} name={name} />
          </div>
        )}
      </div>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
        <KindTabs view={view} base={base} />
        <div className="flex max-w-full items-center gap-3">
          {/* Keyed so the field follows when a link changes the view. */}
          <Form key={listHref(view)} action={base} className="min-w-0">
            <SubmitSelect
              name="sort"
              aria-label="Sort by"
              defaultValue={view.sort}
              className="w-full rounded-md border border-line bg-panel px-3 py-2.5"
            >
              {LIST_SORTS.map((sort) => (
                <option key={sort} value={sort}>
                  {(isOwn ? SORT_LABELS : THEIR_SORT_LABELS)[sort]}
                </option>
              ))}
            </SubmitSelect>
            <input type="hidden" name="status" value={view.status} />
            {view.kind === "manga" && (
              <input type="hidden" name="kind" value="manga" />
            )}
          </Form>
          <LookSwitch look={look} />
        </div>
      </div>
      <SectionTabs view={view} base={base} counts={counts} />

      {!anime ? (
        <p role="alert" className="mt-8">
          Titles and covers aren&apos;t loading right now. Try again in a
          minute.
        </p>
      ) : countSection(counts, view.status) === 0 ? (
        <p className="mt-8 text-muted">Nothing here yet.</p>
      ) : items.length === 0 ? (
        <p className="mt-8 text-muted">There&apos;s nothing to show here.</p>
      ) : look === "table" ? (
        <TheirTable {...shown} />
      ) : (
        <TheirCovers {...shown} />
      )}
      {/* Others don't need to know: it's mostly adult titles. */}
      {isOwn && anime && missing > 0 && (
        <p className="mt-6 text-sm text-muted">
          {missing} {missing === 1 ? "title" : "titles"} on this page can&apos;t
          be shown.
        </p>
      )}
      <div className="mt-10">
        <PageLinks
          page={page}
          lastPage={lastPage}
          href={(number) => listHref({ ...view, page: number }, base)}
        />
      </div>
    </>
  );
}

const LOOKS = {
  covers: {
    name: "Covers",
    icon: "M2 2h5v7H2zM9 2h5v7H9zM2 11h5v3H2zM9 11h5v3H9z",
  },
  table: { name: "Table", icon: "M2 3h12v2H2zM2 7h12v2H2zM2 11h12v2H2z" },
};

/** Works without JavaScript too, and stays the same on every list. */
function LookSwitch({ look }: { look: ListLook }) {
  return (
    <form
      action={chooseListLook}
      role="group"
      aria-label="Look of the list"
      className="flex shrink-0 rounded-md border border-line bg-panel p-1"
    >
      {LIST_LOOKS.map((option) => (
        <button
          key={option}
          name="look"
          value={option}
          aria-pressed={option === look}
          className="flex min-h-9 min-w-9 cursor-pointer items-center justify-center gap-2 rounded px-2 text-sm font-semibold hover:text-accent-ink aria-pressed:bg-accent aria-pressed:text-ink sm:px-3"
        >
          <svg viewBox="0 0 16 16" aria-hidden className="size-4 fill-current">
            <path d={LOOKS[option].icon} />
          </svg>
          <span className="max-sm:sr-only">{LOOKS[option].name}</span>
        </button>
      ))}
    </form>
  );
}
