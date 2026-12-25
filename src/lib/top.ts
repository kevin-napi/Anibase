import type { Cover, MediaKind, Title } from "./types";

export type TopMedia = {
  id: number;
  title: Title;
  coverImage: Cover;
  format: string | null;
  episodes: number | null;
  chapters: number | null;
  startDate: { year: number | null } | null;
  averageScore: number | null;
  /** How many people have it on a list on AniList. */
  popularity: number | null;
  favourites: number | null;
};

/** What AniList is asked for. Left out is anything. */
export type TopFilters = {
  sort: "SCORE_DESC" | "POPULARITY_DESC" | "FAVOURITES_DESC";
  status?: "RELEASING";
  format?: "MOVIE" | "NOVEL";
  /** Songs and light novels would be out of place among the others. */
  notFormat?: "MUSIC" | "NOVEL";
  /** On more lists than this, or a few fans could lift anything to the top. */
  popularity?: number;
};

export type TopList = {
  id: string;
  /** On its tab. */
  label: string;
  /** Above the board. */
  title: string;
  filters: TopFilters;
};

/** The first one is what the page opens with. */
export const TOP_LISTS: Record<MediaKind, TopList[]> = {
  anime: [
    {
      id: "rated",
      label: "Highest rated",
      title: "Highest rated of all time",
      filters: { sort: "SCORE_DESC", notFormat: "MUSIC" },
    },
    {
      id: "popular",
      label: "Most popular",
      title: "On the most lists",
      filters: { sort: "POPULARITY_DESC", notFormat: "MUSIC" },
    },
    {
      id: "airing",
      label: "Airing now",
      title: "Highest rated of what's airing now",
      filters: {
        sort: "SCORE_DESC",
        status: "RELEASING",
        notFormat: "MUSIC",
        popularity: 5000,
      },
    },
    {
      id: "movies",
      label: "Movies",
      title: "Highest rated movies",
      filters: { sort: "SCORE_DESC", format: "MOVIE" },
    },
    {
      id: "favorites",
      label: "Most favorited",
      title: "The most people's favorite",
      filters: { sort: "FAVOURITES_DESC", notFormat: "MUSIC" },
    },
  ],
  manga: [
    {
      id: "rated",
      label: "Highest rated",
      title: "Highest rated of all time",
      filters: { sort: "SCORE_DESC", notFormat: "NOVEL" },
    },
    {
      id: "popular",
      label: "Most popular",
      title: "On the most lists",
      filters: { sort: "POPULARITY_DESC", notFormat: "NOVEL" },
    },
    {
      id: "running",
      label: "Still running",
      title: "Highest rated of what's still running",
      filters: {
        sort: "SCORE_DESC",
        status: "RELEASING",
        notFormat: "NOVEL",
        popularity: 5000,
      },
    },
    {
      id: "novels",
      label: "Light novels",
      title: "Highest rated light novels",
      filters: { sort: "SCORE_DESC", format: "NOVEL" },
    },
    {
      id: "favorites",
      label: "Most favorited",
      title: "The most people's favorite",
      filters: { sort: "FAVOURITES_DESC", notFormat: "NOVEL" },
    },
  ],
};

export const TOP_PAGE_SIZE = 25;
/** A top 100. */
export const TOP_PAGES = 4;

type RawParams = Record<string, string | string[] | undefined>;

/** Which list and page an address means, which may be anything. */
export function parseTop(
  kind: MediaKind,
  params: RawParams,
): { list: TopList; page: number } {
  const lists = TOP_LISTS[kind];
  const page = [2, 3, 4].find((number) => String(number) === params.page) ?? 1;
  return { list: lists.find(({ id }) => id === params.list) ?? lists[0], page };
}

export function topHref(kind: MediaKind, list?: string, page = 1): string {
  const params = new URLSearchParams();
  if (list && list !== TOP_LISTS[kind][0].id) params.set("list", list);
  if (page > 1) params.set("page", String(page));
  const query = params.toString();
  return (kind === "anime" ? "/top" : "/top/manga") + (query && `?${query}`);
}

export const rankOf = (page: number, index: number): number =>
  (page - 1) * TOP_PAGE_SIZE + index + 1;
