import type { MediaKind, Season } from "./types";

export const GENRES = [
  "Action",
  "Adventure",
  "Comedy",
  "Drama",
  "Ecchi",
  "Fantasy",
  "Horror",
  "Mahou Shoujo",
  "Mecha",
  "Music",
  "Mystery",
  "Psychological",
  "Romance",
  "Sci-Fi",
  "Slice of Life",
  "Sports",
  "Supernatural",
  "Thriller",
] as const;
export const SEASONS = [
  "WINTER",
  "SPRING",
  "SUMMER",
  "FALL",
] as const satisfies Season[];
export const FORMATS = [
  "TV",
  "TV_SHORT",
  "MOVIE",
  "SPECIAL",
  "OVA",
  "ONA",
  "MUSIC",
] as const;
export const MANGA_FORMATS = ["MANGA", "NOVEL", "ONE_SHOT"] as const;
export const STATUSES = [
  "RELEASING",
  "FINISHED",
  "NOT_YET_RELEASED",
  "HIATUS",
  "CANCELLED",
] as const;
/** The first option is the default and stays out of URLs. */
export const SORTS = ["popular", "score", "trending", "newest"] as const;

export const FIRST_YEAR = 1940;
export const PAGE_SIZE = 24;
/** AniList refuses to page past 5000 entries. */
export const MAX_PAGE = Math.floor(5000 / PAGE_SIZE);

export type SearchFilters = {
  q?: string;
  genre?: (typeof GENRES)[number];
  season?: Season;
  year?: number;
  format?: (typeof FORMATS | typeof MANGA_FORMATS)[number];
  status?: (typeof STATUSES)[number];
  sort: (typeof SORTS)[number];
  page: number;
};

type RawParams = Record<string, string | string[] | undefined>;

/** Turns untrusted URL params into filters, dropping anything invalid. */
export function parseFilters(
  params: RawParams,
  kind: MediaKind = "anime",
): SearchFilters {
  const get = (name: string) => {
    const value = params[name];
    return (Array.isArray(value) ? value[0] : value)?.trim() || undefined;
  };
  const oneOf = <T extends string>(name: string, options: readonly T[]) => {
    const value = get(name);
    return options.find((option) => option === value);
  };
  const integer = (name: string, min: number, max: number) => {
    const value = get(name);
    if (!value || !/^\d{1,9}$/.test(value)) return undefined;
    const number = Number(value);
    return number >= min && number <= max ? number : undefined;
  };

  return {
    q: get("q")?.replace(/\s+/g, " ").slice(0, 100),
    genre: oneOf("genre", GENRES),
    // Manga have no seasons.
    season: kind === "anime" ? oneOf("season", SEASONS) : undefined,
    year: integer("year", FIRST_YEAR, 2100),
    format: oneOf("format", kind === "anime" ? FORMATS : MANGA_FORMATS),
    status: oneOf("status", STATUSES),
    sort: oneOf("sort", SORTS) ?? SORTS[0],
    page: integer("page", 1, MAX_PAGE) ?? 1,
  };
}

const SEARCH_PATHS: Record<MediaKind, string> = {
  anime: "/search",
  manga: "/manga",
};

export function searchHref(
  filters: Partial<SearchFilters>,
  kind: MediaKind = "anime",
): string {
  const params = new URLSearchParams();
  for (const [name, value] of Object.entries(filters)) {
    if (!value) continue;
    if (name === "page" && value === 1) continue;
    if (name === "sort" && value === SORTS[0]) continue;
    params.set(name, String(value));
  }
  const query = params.toString();
  return SEARCH_PATHS[kind] + (query && `?${query}`);
}
