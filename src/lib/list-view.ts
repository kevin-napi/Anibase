import { isListStatus, LIST_STATUSES, type ListStatus } from "./list.ts";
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

/** On someone else's list. */
export const THEIR_SORT_LABELS: Record<ListSort, string> = {
  ...SORT_LABELS,
  highest: "Their rating, highest first",
  lowest: "Their rating, lowest first",
};

export const LIST_LOOKS = ["covers", "table"] as const;
/** How someone likes to see other people's lists. */
export type ListLook = (typeof LIST_LOOKS)[number];

/** Remembers that in their browser. */
export const LOOK_COOKIE = "list-look";

export const parseLook = (value: unknown): ListLook =>
  LIST_LOOKS.find((look) => look === value) ?? "covers";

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

/** Where a list opens: the first section with something in it. */
export const firstSection = (
  counts: Partial<Record<ListStatus, number>>,
): ListStatus => LIST_STATUSES.find((status) => counts[status]) ?? "watching";

/**
 * Without a status, the page picks a section itself. `base` is the address of
 * the list, for someone else's.
 */
export function listHref(
  {
    kind,
    status,
    sort,
    q,
    page,
  }: Omit<ListView, "status"> & Partial<Pick<ListView, "status">>,
  base = "/list",
): string {
  const params = new URLSearchParams();
  if (status) params.set("status", status);
  if (kind === "manga") params.set("kind", kind);
  if (sort !== "updated") params.set("sort", sort);
  if (q) params.set("q", q);
  if (page > 1) params.set("page", String(page));
  return params.size > 0 ? `${base}?${params}` : base;
}

/** The first and last page and those around the current one: 1, 4, 5, 6, 9. */
export function pageNumbers(page: number, lastPage: number): number[] {
  return Array.from({ length: lastPage }, (_, index) => index + 1).filter(
    (number) =>
      number === 1 || number === lastPage || Math.abs(number - page) <= 1,
  );
}
