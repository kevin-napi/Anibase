import { isListStatus, type ListStatus } from "./list.ts";
import type { MediaKind } from "./types.ts";

export const LIST_SORTS = [
  "updated",
  "title",
  "highest",
  "lowest",
  "newest",
] as const;
export type ListSort = (typeof LIST_SORTS)[number];

export const SORT_LABELS: Record<ListSort, string> = {
  updated: "Recently updated",
  title: "Title, A to Z",
  highest: "My rating, highest first",
  lowest: "My rating, lowest first",
  newest: "Newest releases",
};

/** What part of a list to show, as kept in the address of the page. */
export type ListView = {
  kind: MediaKind;
  status: ListStatus | "all";
  sort: ListSort;
  q: string;
  page: number;
};

type Params = Record<string, string | string[] | undefined>;

/**
 * `from` is the section a form was sent from. It only counts without a search,
 * because a new search looks through the whole list.
 */
export function parseListView({
  kind,
  status,
  from,
  sort,
  q,
  page,
}: Params): ListView {
  const search = typeof q === "string" ? q.trim().slice(0, 100) : "";
  const section = status ?? (search ? "all" : from);
  return {
    kind: kind === "manga" ? "manga" : "anime",
    status: section === "all" || isListStatus(section) ? section : "watching",
    sort: LIST_SORTS.find((option) => option === sort) ?? "updated",
    q: search,
    page: Math.max(Math.trunc(Number(page)) || 1, 1),
  };
}

export function listHref({ kind, status, sort, q, page }: ListView): string {
  const params = new URLSearchParams({ status });
  if (kind === "manga") params.set("kind", kind);
  if (sort !== "updated") params.set("sort", sort);
  if (q) params.set("q", q);
  if (page > 1) params.set("page", String(page));
  return `/list?${params}`;
}

/** The first and last page and those around the current one: 1, 4, 5, 6, 9. */
export function pageNumbers(page: number, lastPage: number): number[] {
  return Array.from({ length: lastPage }, (_, index) => index + 1).filter(
    (number) =>
      number === 1 || number === lastPage || Math.abs(number - page) <= 1,
  );
}
