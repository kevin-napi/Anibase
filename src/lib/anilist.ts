import "server-only";
import { cacheLife } from "next/cache";
import { currentSeason, nextSeason } from "./format";
import { LAST_RANK, type Candidate } from "./loot";
import { MAX_PAGE, PAGE_SIZE, type SearchFilters } from "./search";
import { pickSpotlight, type Spotlight, type SpotlightShow } from "./spotlight";
import type { AnimeDetail, AnimePreview, AnimeSummary, Title } from "./types";

// The only module that talks to AniList. Pages depend on ./types, so the data
// source can be swapped here. AniList's terms forbid mass collection: fetch on
// demand and cache briefly, never copy the catalogue into our own database.
const API_URL = "https://graphql.anilist.co";

const SUMMARY_FIELDS = `
  id
  title { romaji english }
  coverImage { extraLarge color }
  bannerImage
  description(asHtml: false)
  format
  episodes
  season
  seasonYear
  averageScore
  genres
  nextAiringEpisode { airingAt episode }
`;

async function query<T>(
  body: string,
  variables: Record<string, unknown>,
): Promise<T | null> {
  const res = await fetch(API_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ query: body, variables }),
    signal: AbortSignal.timeout(10_000),
  });
  if (res.status === 404) return null;
  if (!res.ok) {
    const reason = (await res.text()).slice(0, 300);
    throw new Error(`AniList responded with ${res.status}: ${reason}`);
  }
  const json: { data: T | null; errors?: { message: string }[] } =
    await res.json();
  if (json.errors?.length || !json.data) {
    throw new Error(
      `AniList: ${json.errors?.[0]?.message ?? "empty response"}`,
    );
  }
  return json.data;
}

export type HomeData = {
  trending: AnimeSummary[];
  airing: AnimePreview[];
  upcoming: AnimePreview[];
  spotlight: Spotlight | null;
};

/** Everything the home page shows, in a single API request. */
export async function getHomeData(): Promise<HomeData> {
  "use cache";
  cacheLife("hours");

  const now = new Date();
  const current = currentSeason(now);
  const next = nextSeason(current);
  type Page<T> = { media: T[] };

  const data = await query<{
    trending: Page<AnimeSummary>;
    airing: Page<AnimePreview>;
    upcoming: Page<AnimePreview>;
    spotlight: Page<SpotlightShow>;
  }>(
    `query ($season: MediaSeason, $year: Int, $nextSeason: MediaSeason, $nextYear: Int) {
      trending: Page(perPage: 13) {
        media(type: ANIME, isAdult: false, sort: TRENDING_DESC) { ...summary }
      }
      airing: Page(perPage: 12) {
        media(type: ANIME, isAdult: false, status: RELEASING, season: $season, seasonYear: $year, sort: POPULARITY_DESC) { ...preview }
      }
      upcoming: Page(perPage: 12) {
        media(type: ANIME, isAdult: false, status: NOT_YET_RELEASED, season: $nextSeason, seasonYear: $nextYear, sort: POPULARITY_DESC) { ...preview }
      }
      spotlight: Page(perPage: 5) {
        media(type: ANIME, isAdult: false, genre_not_in: ["Ecchi"], status: RELEASING, season: $season, seasonYear: $year, sort: POPULARITY_DESC) {
          id
          title { romaji english }
          characters(role: MAIN, sort: FAVOURITES_DESC, perPage: 1) {
            nodes { name { full } image { large } }
          }
        }
      }
    }
    fragment summary on Media { ${SUMMARY_FIELDS} }
    fragment preview on Media {
      ...summary
      source
      studios(isMain: true) { nodes { id name } }
      startDate { year month day }
    }`,
    {
      season: current.season,
      year: current.year,
      nextSeason: next.season,
      nextYear: next.year,
    },
  );
  if (!data) throw new Error("AniList returned no lists");
  return {
    trending: data.trending.media,
    airing: data.airing.media,
    upcoming: data.upcoming.media,
    spotlight: pickSpotlight(data.spotlight.media, now),
  };
}

/** Returns null when the anime does not exist or is adult-only. */
export async function getAnime(id: number): Promise<AnimeDetail | null> {
  "use cache";
  cacheLife("hours");

  const data = await query<{ Media: AnimeDetail | null }>(
    `query ($id: Int) {
      Media(id: $id, type: ANIME, isAdult: false) {
        ${SUMMARY_FIELDS}
        siteUrl
        status
        duration
        popularity
        source
        startDate { year month day }
        studios(isMain: true) { nodes { id name } }
        trailer { id site }
        characters(sort: [ROLE, RELEVANCE, ID], perPage: 12) {
          edges {
            role
            node { id name { full } image { large } }
            voiceActors(language: JAPANESE) { id name { full } }
          }
        }
        relations {
          edges {
            relationType
            node { id type isAdult format title { romaji english } coverImage { extraLarge color } }
          }
        }
      }
    }`,
    { id },
  );
  return data?.Media ?? null;
}

/** AniList's largest page, so the most ids getAnimeByIds takes at once. */
export const MAX_IDS = 50;

/** Fetches up to MAX_IDS anime in one request, keyed by id. */
export async function getAnimeByIds(
  ids: number[],
): Promise<Map<number, AnimeSummary>> {
  if (ids.length === 0) return new Map();
  // Sorted, so reordering a list doesn't cost another request.
  const anime = await cachedAnimeByIds(ids.toSorted((a, b) => a - b));
  return new Map(anime.map((item) => [item.id, item]));
}

async function cachedAnimeByIds(ids: number[]): Promise<AnimeSummary[]> {
  "use cache";
  cacheLife("hours");

  const data = await query<{ Page: { media: AnimeSummary[] } }>(
    `query ($ids: [Int], $perPage: Int) {
      Page(perPage: $perPage) {
        media(id_in: $ids, type: ANIME, isAdult: false) { ${SUMMARY_FIELDS} }
      }
    }`,
    { ids, perPage: MAX_IDS },
  );
  if (!data) throw new Error("AniList returned no anime");
  return data.Page.media;
}

const SORT_ORDERS: Record<SearchFilters["sort"], string> = {
  popular: "POPULARITY_DESC",
  score: "SCORE_DESC",
  trending: "TRENDING_DESC",
  newest: "START_DATE_DESC",
};

export type SearchResults = { anime: AnimeSummary[]; hasNextPage: boolean };

export async function searchAnime(
  filters: SearchFilters,
): Promise<SearchResults> {
  // Titles match case-insensitively, so share cache entries between casings.
  return cachedSearch({ ...filters, q: filters.q?.toLowerCase() });
}

async function cachedSearch(filters: SearchFilters): Promise<SearchResults> {
  "use cache";
  cacheLife("hours");

  const { q, genre, season, year, format, status, sort, page } = filters;
  // Undefined variables are left out of the JSON, which AniList reads as
  // "don't filter on this".
  const data = await query<{
    Page: { pageInfo: { hasNextPage: boolean }; media: AnimeSummary[] };
  }>(
    `query ($page: Int, $perPage: Int, $search: String, $genre: String, $season: MediaSeason, $year: Int, $format: MediaFormat, $status: MediaStatus, $sort: [MediaSort]) {
      Page(page: $page, perPage: $perPage) {
        pageInfo { hasNextPage }
        media(type: ANIME, isAdult: false, search: $search, genre: $genre, season: $season, seasonYear: $year, format: $format, status: $status, sort: $sort) { ${SUMMARY_FIELDS} }
      }
    }`,
    {
      page,
      perPage: PAGE_SIZE,
      search: q,
      genre,
      season,
      year,
      format,
      status,
      sort: [SORT_ORDERS[sort]],
    },
  );
  if (!data) throw new Error("AniList returned no search results");
  return {
    anime: data.Page.media,
    hasNextPage: data.Page.pageInfo.hasNextPage && page < MAX_PAGE,
  };
}

type CharacterNode = {
  id: number;
  name: { full: string | null };
  image: { large: string | null };
  favourites: number;
  /** The character's most popular series of any kind, then anime only. */
  media: { nodes: { isAdult: boolean; title: Title }[] };
  anime: { nodes: { id: number; isAdult: boolean; title: Title }[] };
};

const CHARACTER_FIELDS = `
  id
  name { full }
  image { large }
  favourites
  media(sort: POPULARITY_DESC, perPage: 1) { nodes { isAdult title { romaji english } } }
  anime: media(type: ANIME, sort: POPULARITY_DESC, perPage: 1) { nodes { id isAdult title { romaji english } } }
`;

/** Leaves out characters from adult series and ones without a portrait. */
function toCandidates(characters: CharacterNode[]): Candidate[] {
  return characters.flatMap(({ id, name, image, favourites, ...character }) => {
    const media = character.media.nodes[0];
    const anime = character.anime.nodes.find((node) => !node.isAdult);
    if (!media || media.isAdult || !name.full) return [];
    if (!image.large || image.large.includes("/default.")) return [];
    return {
      id,
      favourites,
      name: name.full,
      image: image.large,
      animeId: anime?.id ?? null,
      series: (anime ?? media).title,
    };
  });
}

async function queryCharacters(
  filter: { page: number } | { ids: number[] },
): Promise<Candidate[]> {
  // AniList rejects a query that declares a variable it doesn't use.
  const [declared, page, characters] =
    "page" in filter
      ? ["$page: Int", "page: $page, ", "sort: FAVOURITES_DESC"]
      : ["$ids: [Int]", "", "id_in: $ids"];
  const data = await query<{ Page: { characters: CharacterNode[] } }>(
    `query (${declared}) {
      Page(${page}perPage: ${MAX_IDS}) {
        characters(${characters}) { ${CHARACTER_FIELDS} }
      }
    }`,
    filter,
  );
  if (!data) throw new Error("AniList returned no characters");
  return toCandidates(data.Page.characters);
}

/** One page of characters, most favourited first. */
export async function getRankedCharacters(page: number): Promise<Candidate[]> {
  "use cache";
  cacheLife("hours");
  return queryCharacters({ page });
}

/** Unknown ids are skipped, so this can return fewer than asked for. */
export async function sampleCharacters(ids: number[]): Promise<Candidate[]> {
  return queryCharacters({ ids });
}

export async function getCharactersByIds(
  ids: number[],
): Promise<Map<number, Candidate>> {
  if (ids.length === 0) return new Map();
  const characters = await cachedCharactersByIds(ids.toSorted((a, b) => a - b));
  return new Map(characters.map((item) => [item.id, item]));
}

async function cachedCharactersByIds(ids: number[]): Promise<Candidate[]> {
  "use cache";
  cacheLife("hours");
  return queryCharacters({ ids });
}

/** The newest character id, and the favourites of the last ranked character. */
export async function getCharacterLimits(): Promise<{
  newestId: number;
  lastRankedFavourites: number;
}> {
  "use cache";
  cacheLife("days");

  const data = await query<{
    newest: { characters: { id: number }[] };
    last: { characters: { favourites: number }[] };
  }>(
    `query ($rank: Int) {
      newest: Page(perPage: 1) { characters(sort: ID_DESC) { id } }
      last: Page(page: $rank, perPage: 1) { characters(sort: FAVOURITES_DESC) { favourites } }
    }`,
    { rank: LAST_RANK },
  );
  const newest = data?.newest.characters[0];
  const last = data?.last.characters[0];
  if (!newest || !last) throw new Error("AniList returned no characters");
  return { newestId: newest.id, lastRankedFavourites: last.favourites };
}
