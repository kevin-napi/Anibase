import "server-only";
import { unstable_rethrow } from "next/navigation";
import { findAmong, getMediaByIds, MAX_IDS } from "./anilist";
import { LIST_STATUSES, type ListStatus } from "./list";
import {
  getListCounts,
  getListIds,
  getListPage,
  type ListRow,
} from "./list-data";
import type { ListView } from "./list-view";
import type { AnimeSummary } from "./types";

/** Null when AniList isn't responding. */
export async function orNull<T>(request: Promise<T>): Promise<T | null> {
  try {
    return await request;
  } catch (error) {
    unstable_rethrow(error); // Next.js signals prerendering with errors.
    console.error(error);
    return null;
  }
}

export type LoadedList = {
  counts: Partial<Record<ListStatus, number>>;
  page: number;
  lastPage: number;
  rows: ListRow[];
  /** Null when AniList isn't responding. */
  anime: Map<number, AnimeSummary> | null;
};

const byId = (anime: AnimeSummary[]) =>
  new Map(anime.map((item) => [item.id, item]));

/** Puts rows in the order AniList returned the anime. */
function inOrder(rows: ListRow[], anime: AnimeSummary[]): ListRow[] {
  const found = new Map(rows.map((row) => [row.mediaId, row]));
  return anime.flatMap(({ id }) => found.get(id) ?? []);
}

/** One page of a list, with the anime or manga on it. */
export async function loadList(
  userId: string,
  view: ListView,
): Promise<LoadedList> {
  // Only AniList knows titles and dates.
  const aniListSort =
    view.sort === "title" || view.sort === "newest" ? view.sort : null;

  if (view.q) {
    const matches = await orNull(
      getListIds(userId, { kind: view.kind, status: "all" }).then((ids) =>
        findAmong(ids, { q: view.q, sort: aniListSort ?? "match", page: 1 }),
      ),
    );
    const ids = matches?.map((item) => item.id) ?? [];
    const [counts, rows] = await Promise.all([
      getListCounts(userId, view.kind, ids),
      getListPage(userId, { ...view, page: 1 }, MAX_IDS, ids),
    ]);
    return {
      counts,
      page: 1,
      lastPage: 1,
      rows: aniListSort ? inOrder(rows, matches ?? []) : rows,
      anime: matches && byId(matches),
    };
  }

  const counts = await getListCounts(userId, view.kind);
  const lastPage = Math.max(
    1,
    Math.ceil(countSection(counts, view.status) / MAX_IDS),
  );
  const page = Math.min(view.page, lastPage);

  if (aniListSort) {
    const ids = await getListIds(userId, view);
    const anime = await orNull(
      findAmong(ids, { q: "", sort: aniListSort, page }),
    );
    if (anime) {
      const rows = await getListPage(
        userId,
        { ...view, page: 1 },
        MAX_IDS,
        anime.map((item) => item.id),
      );
      return {
        counts,
        page,
        lastPage,
        rows: inOrder(rows, anime),
        anime: byId(anime),
      };
    }
  }

  const rows = await getListPage(userId, { ...view, page }, MAX_IDS);
  // The list itself still works without AniList, just with no titles or covers.
  const anime = aniListSort
    ? null
    : await orNull(getMediaByIds(rows.map((row) => row.mediaId)));
  return { counts, page, lastPage, rows, anime };
}

export function countSection(
  counts: LoadedList["counts"],
  section: ListView["status"],
): number {
  return section === "all"
    ? LIST_STATUSES.reduce((sum, status) => sum + (counts[status] ?? 0), 0)
    : (counts[section] ?? 0);
}
