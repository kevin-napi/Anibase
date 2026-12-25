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
  /** The slug of a theme or of another tag, which may not exist. */
  theme?: string;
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
    theme: get("theme")?.match(/^[a-z0-9-]{1,50}$/)?.[0],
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
  manga: "/manga/search",
};

/** What can be in the address of a search, in the order of SearchFilters. */
const FILTER_NAMES = [
  "q",
  "genre",
  "theme",
  "season",
  "year",
  "format",
  "status",
  "sort",
  "page",
] as const satisfies (keyof SearchFilters)[];

/** Manga searches used to be at /manga. For next.config.ts. */
export const OLD_SEARCHES = FILTER_NAMES.map((key) => ({
  source: "/manga",
  has: [{ type: "query" as const, key }],
  destination: SEARCH_PATHS.manga,
  permanent: false,
}));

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

/** Where to search, besides everything at once. */
export const PLACES = [
  { id: "anime", label: "Anime", path: SEARCH_PATHS.anime },
  { id: "manga", label: "Manga", path: SEARCH_PATHS.manga },
  { id: "characters", label: "Characters", path: "/characters" },
  { id: "voices", label: "Voices", path: "/voice-actors" },
  { id: "companies", label: "Companies", path: "/companies" },
  { id: "forum", label: "Forum", path: "/forum/search" },
  { id: "users", label: "Users", path: "/users" },
] as const;

export const MAX_QUERY = 100;

/** Searches everything at `/find`, or one place at its own page. */
export const findHref = (q: string, path = "/find") =>
  `${path}?${new URLSearchParams({ q: q.trim() })}`;

/** Where a place to search leads: to results, or to a look around it. */
export function placeHref({ id, path }: (typeof PLACES)[number], q: string) {
  if (q.trim()) return findHref(q, path);
  return id === "anime" || id === "manga" || id === "forum" ? `/${id}` : path;
}

/** A search from the address, which may be anything. */
export const parseQuery = (value: string | string[] | undefined): string =>
  String((Array.isArray(value) ? value[0] : value) ?? "")
    .replace(/[\s\0]+/g, " ") // Postgres refuses zero bytes.
    .trim()
    .slice(0, MAX_QUERY)
    .toWellFormed(); // AniList refuses half an emoji.

/** The same for "Yuuki Kaji" and "kaji yuki": long vowels have many spellings. */
const nameKey = (name: string) =>
  name
    .toLowerCase()
    .replace(/ou|oo/g, "o")
    .replace(/uu/g, "u")
    .split(/\s+/)
    .filter(Boolean)
    .sort()
    .join(" ");

/** One letter would find nearly everyone; one Japanese character wouldn't. */
export const isSearchable = (q: string) => !/^@?[\x00-\x7f]?$/.test(q);

type Names = Record<
  "anime" | "manga" | "characters" | "voices" | "companies",
  string[]
>;
type Section = keyof Names;

/**
 * Which results to show first. Anime usually, but someone who types the exact
 * name of a person or company is looking for that.
 */
export function sectionOrder(q: string, names: Names): Section[] {
  const isExact = (section: Section) =>
    names[section].some((name) => nameKey(name) === nameKey(q));
  const usual: Section[] = [
    "anime",
    "manga",
    "characters",
    "voices",
    "companies",
  ];
  const best = usual.find(isExact) ?? "anime";
  return [best, ...usual.filter((section) => section !== best)];
}
