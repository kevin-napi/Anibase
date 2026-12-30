import "server-only";
import { cacheLife } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import { Allowance, type Patience } from "./allowance";
import {
  startingPoints,
  type BrowseRow,
  type MediaCard,
  type WellRated,
} from "./browse";
import { companyAnime, toCompanies, type StudioNode } from "./companies";
import { displayTitle, nextSeason, type SeasonOfYear } from "./format";
import { bestMatch, type LookedUp } from "./look-up";
import { LAST_RANK, type Candidate } from "./loot";
import { titleRanker } from "./options";
import type { RecapMedia } from "./recap";
import type { StatsMedia } from "./stats";
import { NEW_FOR, type UpNextMedia } from "./up-next";
import { PAGE_SIZE, type SearchFilters } from "./search";
import { toSpotlights, type Spotlight, type SpotlightShow } from "./spotlight";
import {
  toThemes,
  withoutSpoilers,
  type Theme,
  type ThemeFilter,
} from "./themes";
import type {
  Airing,
  AnimePreview,
  AnimeSummary,
  CharacterDetail,
  CompanyDetail,
  Cover,
  MediaDetail,
  MediaKind,
  Person,
  Title,
  VoiceActorDetail,
} from "./types";
import {
  toUpcoming,
  withoutSeason,
  type UpcomingGroup,
  type UpcomingMedia,
} from "./upcoming";
import { TOP_PAGE_SIZE, type TopFilters, type TopMedia } from "./top";

// The only module that talks to AniList. Pages depend on ./types, so the data
// source can be swapped here. AniList's terms forbid mass collection: fetch on
// demand and cache briefly, never copy the catalogue into our own database.
//
// Its request limit covers the whole site, so results go in the "remote" cache,
// which every server of a host shares. Locally that's just memory.
const API_URL = "https://graphql.anilist.co";

const SUMMARY_FIELDS = `
  id
  title { romaji english }
  coverImage { extraLarge color }
  bannerImage
  description(asHtml: false)
  format
  status
  episodes
  chapters
  season
  seasonYear
  averageScore
  genres
  nextAiringEpisode { airingAt episode }
`;

const PREVIEW_FIELDS = `
  source
  studios(isMain: true) { nodes { id name } }
  startDate { year month day }
`;

export class AniListError extends Error {
  readonly status: number;
  /** In seconds. */
  readonly retryAfter: number;

  // Written out, as Node.js can't run the shorthand in tests.
  constructor(status: number, retryAfter: number, reason: string) {
    super(`AniList responded with ${status}: ${reason}`);
    this.status = status;
    this.retryAfter = retryAfter;
  }
}

// Every server has its own address, which is what AniList counts by.
const allowance = new Allowance();

async function query<T>(
  body: string,
  variables: Record<string, unknown>,
  /** Whether to refuse when it would leave too little for the rest. */
  patience: Patience = "none",
): Promise<T | null> {
  // AniList counts every list in a request.
  const cost = body.match(/\bPage\s*\(/g)?.length ?? 1;
  const wait = allowance.wait(cost, patience);
  if (wait > 0) throw new AniListError(429, wait, "too many requests of ours");
  allowance.spend(cost);
  const res = await fetch(API_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ query: body, variables }),
    signal: AbortSignal.timeout(10_000),
  });
  allowance.update(res.headers);
  if (res.status === 404) return null;
  if (!res.ok) {
    const reason = (await res.text()).slice(0, 300);
    const retryAfter = Number(res.headers.get("retry-after")) || 60;
    if (res.status === 429) allowance.pause(retryAfter);
    throw new AniListError(res.status, retryAfter, reason);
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
  /** Most popular first, finished ones too, so an index gives the rank. */
  season: AnimePreview[];
  /** The same for the next season. */
  upcoming: AnimePreview[];
  /** Who could be in the logo, from the most popular anime of the season down. */
  spotlights: Spotlight[];
};

/**
 * Everything the home page shows, in a single API request. It takes the season so
 * that a kept answer is never shown as another season's.
 */
export async function getHomeData(current: SeasonOfYear): Promise<HomeData> {
  "use cache: remote";
  cacheLife("hours");

  const next = nextSeason(current);
  type Page<T> = { media: T[] };

  const data = await query<{
    trending: Page<AnimeSummary>;
    season: Page<AnimePreview>;
    upcoming: Page<AnimePreview>;
    spotlight: Page<SpotlightShow>;
  }>(
    `query ($season: MediaSeason, $year: Int, $nextSeason: MediaSeason, $nextYear: Int) {
      trending: Page(perPage: 17) {
        media(type: ANIME, isAdult: false, sort: TRENDING_DESC) { ...summary }
      }
      season: Page(perPage: 12) {
        media(type: ANIME, isAdult: false, status_not: CANCELLED, season: $season, seasonYear: $year, sort: POPULARITY_DESC) { ...preview }
      }
      upcoming: Page(perPage: 12) {
        media(type: ANIME, isAdult: false, status_not: CANCELLED, season: $nextSeason, seasonYear: $nextYear, sort: POPULARITY_DESC) { ...preview }
      }
      spotlight: Page(perPage: 10) {
        media(type: ANIME, isAdult: false, genre_not_in: ["Ecchi"], status_not: CANCELLED, season: $season, seasonYear: $year, sort: POPULARITY_DESC) {
          id
          title { romaji english }
          characters(role: MAIN, sort: FAVOURITES_DESC, perPage: 1) {
            nodes { name { full } image { large } }
          }
        }
      }
    }
    fragment summary on Media { ${SUMMARY_FIELDS} }
    fragment preview on Media { ...summary ${PREVIEW_FIELDS} }`,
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
    season: data.season.media,
    upcoming: data.upcoming.media,
    spotlights: toSpotlights(data.spotlight.media),
  };
}

/** A season's most popular anime, for the home page. */
export async function getSeason({
  season,
  year,
}: SeasonOfYear): Promise<AnimePreview[]> {
  "use cache: remote";
  cacheLife("hours");

  const data = await query<{ Page: { media: AnimePreview[] } }>(
    `query ($season: MediaSeason, $year: Int) {
      Page(perPage: 12) {
        media(type: ANIME, isAdult: false, status_not: CANCELLED, season: $season, seasonYear: $year, sort: POPULARITY_DESC) {
          ${SUMMARY_FIELDS}
          ${PREVIEW_FIELDS}
        }
      }
    }`,
    { season, year },
  );
  if (!data) throw new Error("AniList returned no season");
  return data.Page.media;
}

/**
 * The most popular anime that haven't started, for each season and for the ones
 * without a season, in a single API request.
 */
export async function getUpcoming(
  seasons: SeasonOfYear[],
): Promise<{ seasons: UpcomingGroup[]; undated: UpcomingGroup }> {
  "use cache: remote";
  cacheLife("hours");

  type Page = { pageInfo: { hasNextPage: boolean }; media: UpcomingMedia[] };
  const page = (name: string, filters: string) =>
    `${name}: Page(perPage: ${MAX_IDS}) {
      pageInfo { hasNextPage }
      media(type: ANIME, isAdult: false, status: NOT_YET_RELEASED, sort: POPULARITY_DESC${filters}) { ...upcoming }
    }`;

  const data = await query<Record<string, Page>>(
    `query (${seasons.map((_, i) => `$season${i}: MediaSeason, $year${i}: Int`).join(", ")}) {
      ${seasons.map((_, i) => page(`season${i}`, `, season: $season${i}, seasonYear: $year${i}`)).join("\n")}
      ${page("popular", "")}
      ${page("undated", ", startDate_lesser: 10000000")}
    }
    fragment upcoming on Media {
      id
      title { romaji english }
      coverImage { extraLarge color }
      format
      season
      popularity
      startDate { year month day }
      nextAiringEpisode { airingAt episode }
      studios(isMain: true) { nodes { id name } }
      relations { edges { relationType node { id } } }
    }`,
    Object.fromEntries(
      seasons.flatMap(({ season, year }, i) => [
        [`season${i}`, season],
        [`year${i}`, year],
      ]),
    ),
  );
  if (!data) throw new Error("AniList returned no upcoming anime");

  const group = (media: UpcomingMedia[], { pageInfo }: Page) => ({
    anime: media.map(toUpcoming),
    hasMore: pageInfo.hasNextPage,
  });
  // AniList can't search for "no season". Asking for dates before the year 1000
  // finds the ones without any date, and the popular ones add those that only
  // have a year.
  const { popular, undated } = data;
  return {
    seasons: seasons.map((_, i) => {
      const page = data[`season${i}`];
      return group(page.media, page);
    }),
    undated: group(
      withoutSeason([...undated.media, ...popular.media]),
      undated,
    ),
  };
}

/** Returns null when it does not exist or is adult-only. */
export async function getMedia(
  kind: MediaKind,
  id: number,
): Promise<MediaDetail | null> {
  "use cache: remote";
  cacheLife("hours");

  const data = await query<{ Media: MediaDetail | null }>(
    `query ($id: Int, $type: MediaType) {
      Media(id: $id, type: $type, isAdult: false) {
        ${SUMMARY_FIELDS}
        title { native }
        volumes
        endDate { year month day }
        rankings { rank type year season allTime }
        tags { name rank isGeneralSpoiler isMediaSpoiler isAdult }
        externalLinks { url site type language color icon notes isDisabled }
        staff(sort: RELEVANCE, perPage: 6) { edges { role node { name { full } } } }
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
            node { id type isAdult format popularity startDate { year } title { romaji english } coverImage { extraLarge color } }
          }
        }
      }
    }`,
    { id, type: kind.toUpperCase() },
  );
  return data?.Media ?? null;
}

export const getAnime = (id: number) => getMedia("anime", id);

/** AniList's largest page, so the most ids getMediaByIds takes at once. */
export const MAX_IDS = 50;

type AnyMedia = AnimeSummary & { type: "ANIME" | "MANGA" };

/** Fetches up to MAX_IDS anime and manga in one request, keyed by id. */
export async function getMediaByIds(
  ids: number[],
): Promise<Map<number, AnyMedia>> {
  if (ids.length === 0) return new Map();
  // Sorted, so reordering a list doesn't cost another request.
  const media = await cachedMediaByIds(ids.toSorted((a, b) => a - b));
  return new Map(media.map((item) => [item.id, item]));
}

/** The same, but leaves out manga. */
export async function getAnimeByIds(
  ids: number[],
): Promise<Map<number, AnimeSummary>> {
  const media = await getMediaByIds(ids);
  return new Map([...media].filter(([, { type }]) => type === "ANIME"));
}

async function cachedMediaByIds(ids: number[]): Promise<AnyMedia[]> {
  "use cache: remote";
  cacheLife("hours");

  const data = await query<{ Page: { media: AnyMedia[] } }>(
    `query ($ids: [Int], $perPage: Int) {
      Page(perPage: $perPage) {
        media(id_in: $ids, isAdult: false) { type ${SUMMARY_FIELDS} }
      }
    }`,
    { ids, perPage: MAX_IDS },
  );
  if (!data) throw new Error("AniList returned no media");
  return data.Page.media;
}

/**
 * What's next in up to MAX_IDS anime, keyed by id. Leaves the last requests of a
 * minute to pages that can't do without.
 */
export async function getUpNextMedia(
  ids: number[],
): Promise<Map<number, UpNextMedia>> {
  if (ids.length === 0) return new Map();
  const media = await cachedUpNextMedia(ids.toSorted((a, b) => a - b));
  return new Map(media.map((item) => [item.id, item]));
}

async function cachedUpNextMedia(ids: number[]): Promise<UpNextMedia[]> {
  "use cache: remote";
  cacheLife("hours");

  type Aired = { mediaId: number; episode: number; airingAt: number };
  const now = Math.floor(Date.now() / 1000);
  const data = await query<{
    Page: { media: Omit<UpNextMedia, "lastAired">[] };
    aired: { airingSchedules: Aired[] };
  }>(
    `query ($ids: [Int], $perPage: Int, $from: Int, $to: Int) {
      Page(perPage: $perPage) {
        media(id_in: $ids, type: ANIME, isAdult: false) {
          id
          title { romaji english }
          coverImage { extraLarge color }
          status
          episodes
          nextAiringEpisode { airingAt episode }
        }
      }
      aired: Page(perPage: $perPage) {
        airingSchedules(mediaId_in: $ids, airingAt_greater: $from, airingAt_lesser: $to, sort: TIME_DESC) {
          mediaId
          episode
          airingAt
        }
      }
    }`,
    { ids, perPage: MAX_IDS, from: now - NEW_FOR, to: now },
    "some",
  );
  if (!data) throw new Error("AniList returned no anime");
  return data.Page.media.map((media) => ({
    ...media,
    // Some shows come out all at once.
    lastAired: data.aired.airingSchedules
      .filter(({ mediaId }) => mediaId === media.id)
      .reduce<Aired | null>(
        (last, aired) => (last && last.episode > aired.episode ? last : aired),
        null,
      ),
  }));
}

/** What a recap needs of the given anime, however many there are, keyed by id. */
export async function getRecapMedia(
  ids: number[],
): Promise<Map<number, RecapMedia>> {
  const sorted = ids.toSorted((a, b) => a - b);
  const parts = await Promise.all(
    Array.from({ length: Math.ceil(ids.length / MAX_IDS) }, (_, i) =>
      cachedRecapMedia(sorted.slice(i * MAX_IDS, (i + 1) * MAX_IDS)),
    ),
  );
  return new Map(parts.flat().map((item) => [item.id, item]));
}

async function cachedRecapMedia(ids: number[]): Promise<RecapMedia[]> {
  "use cache: remote";
  cacheLife("days");

  const data = await query<{ Page: { media: RecapMedia[] } }>(
    `query ($ids: [Int], $perPage: Int) {
      Page(perPage: $perPage) {
        media(id_in: $ids, type: ANIME, isAdult: false) {
          id
          title { romaji english }
          coverImage { extraLarge color }
          duration
          genres
          studios(isMain: true) { nodes { id name } }
        }
      }
    }`,
    { ids, perPage: MAX_IDS },
    "some",
  );
  if (!data) throw new Error("AniList returned no media");
  return data.Page.media;
}

/**
 * What stats need of the given anime or manga, however many there are, keyed by
 * id. A long list can take more than one minute's requests. What came back is
 * kept, so trying again gets further.
 */
export async function getStatsMedia(
  kind: MediaKind,
  ids: number[],
): Promise<Map<number, StatsMedia>> {
  const sorted = ids.toSorted((a, b) => a - b);
  // Waits for all of them, as those still on their way might not be kept.
  const parts = await Promise.allSettled(
    Array.from({ length: Math.ceil(ids.length / MAX_IDS) }, (_, i) =>
      cachedStatsMedia(kind, sorted.slice(i * MAX_IDS, (i + 1) * MAX_IDS)),
    ),
  );
  return new Map(
    parts.flatMap((part) => {
      if (part.status === "rejected") throw part.reason;
      return part.value.map((item) => [item.id, item] as const);
    }),
  );
}

async function cachedStatsMedia(
  kind: MediaKind,
  ids: number[],
): Promise<StatsMedia[]> {
  "use cache: remote";
  cacheLife("days");

  const data = await query<{ Page: { media: StatsMedia[] } }>(
    `query ($ids: [Int], $type: MediaType, $perPage: Int) {
      Page(perPage: $perPage) {
        media(id_in: $ids, type: $type, isAdult: false) {
          id
          title { romaji english }
          coverImage { extraLarge color }
          status
          duration
          averageScore
          seasonYear
          startDate { year }
          genres
          studios(isMain: true) { nodes { id name } }
        }
      }
    }`,
    { ids, type: kind.toUpperCase(), perPage: MAX_IDS },
    "some",
  );
  if (!data) throw new Error("AniList returned no media");
  return data.Page.media;
}

const AMONG_SORTS = {
  title: "TITLE_ENGLISH",
  newest: "START_DATE_DESC",
  match: "SEARCH_MATCH",
};

/**
 * Searches or sorts among the given media, however many there are, and returns
 * one page of up to MAX_IDS. Pass the ids in a steady order: they're cached on.
 */
export async function findAmong(
  ids: number[],
  {
    q,
    sort,
    page,
  }: { q: string; sort: keyof typeof AMONG_SORTS; page: number },
): Promise<AnimeSummary[]> {
  // Titles match case-insensitively, so share cache entries between casings.
  return cachedAmong(ids, q.toLowerCase(), sort, page);
}

async function cachedAmong(
  ids: number[],
  q: string,
  sort: keyof typeof AMONG_SORTS,
  page: number,
): Promise<AnimeSummary[]> {
  "use cache: remote";
  cacheLife("hours");

  if (ids.length === 0) return [];
  const data = await query<{ Page: { media: AnimeSummary[] } }>(
    `query ($ids: [Int], $q: String, $sort: [MediaSort], $page: Int, $perPage: Int) {
      Page(page: $page, perPage: $perPage) {
        media(id_in: $ids, search: $q, sort: $sort, isAdult: false) { ${SUMMARY_FIELDS} }
      }
    }`,
    // The id settles ties, so pages can't overlap.
    {
      ids,
      q: q || undefined,
      sort: [AMONG_SORTS[sort], "ID"],
      page,
      perPage: MAX_IDS,
    },
  );
  if (!data) throw new Error("AniList returned no anime");
  return data.Page.media;
}

type MalMatch = {
  id: number;
  idMal: number;
  status: string | null;
  episodes: number | null;
  chapters: number | null;
};

/**
 * Finds up to MAX_IDS anime or manga by their MyAnimeList ids, keyed by those.
 * MyAnimeList numbers the two separately.
 */
export async function getMediaByMalIds(
  kind: MediaKind,
  malIds: number[],
): Promise<Map<number, MalMatch>> {
  const data = await query<{ Page: { media: MalMatch[] } }>(
    `query ($ids: [Int], $type: MediaType, $perPage: Int) {
      Page(perPage: $perPage) {
        media(idMal_in: $ids, type: $type, isAdult: false) { id idMal status episodes chapters }
      }
    }`,
    { ids: malIds, type: kind.toUpperCase(), perPage: MAX_IDS },
    "some",
  );
  if (!data) throw new Error("AniList returned no media");
  return new Map(data.Page.media.map((item) => [item.idMal, item]));
}

export type UserListEntry = {
  status: string | null;
  /** Out of 10, or 0 when not rated. */
  score: number | null;
  progress: number | null;
  /** Any part can be missing. */
  completedAt: MediaDetail["endDate"] | null;
  /** In Unix seconds. */
  updatedAt: number | null;
  media: {
    id: number;
    status: string | null;
    episodes: number | null;
    chapters: number | null;
    isAdult: boolean;
    title: Title;
  };
};

/** AniList's largest chunk of a list, and how many of those we'll read. */
const LIST_CHUNK = 500;
const MAX_CHUNKS = 10;

/** Someone's public anime or manga list, or null if there's no such list to see. */
export async function getUserList(
  kind: MediaKind,
  userName: string,
): Promise<UserListEntry[] | null> {
  const entries = new Map<number, UserListEntry>();
  for (let chunk = 1; chunk <= MAX_CHUNKS; chunk++) {
    const data = await query<{
      MediaListCollection: {
        hasNextChunk: boolean;
        lists: { entries: UserListEntry[] }[];
      } | null;
    }>(
      `query ($userName: String, $type: MediaType, $chunk: Int, $perChunk: Int) {
        MediaListCollection(userName: $userName, type: $type, chunk: $chunk, perChunk: $perChunk) {
          hasNextChunk
          lists {
            entries {
              status
              score(format: POINT_10)
              progress
              completedAt { year month day }
              updatedAt
              media { id status episodes chapters isAdult title { romaji english } }
            }
          }
        }
      }`,
      { userName, type: kind.toUpperCase(), chunk, perChunk: LIST_CHUNK },
      "some",
    ).catch((error) => {
      if (error instanceof AniListError && /private/i.test(error.message)) {
        return null;
      }
      throw error;
    });
    if (!data?.MediaListCollection) return null;
    const { lists, hasNextChunk } = data.MediaListCollection;
    // Something on someone's custom lists shows up once for each.
    for (const entry of lists.flatMap((list) => list.entries)) {
      entries.set(entry.media.id, entry);
    }
    if (!hasNextChunk) break;
  }
  return [...entries.values()];
}

const SORT_ORDERS: Record<SearchFilters["sort"], string> = {
  popular: "POPULARITY_DESC",
  score: "SCORE_DESC",
  trending: "TRENDING_DESC",
  newest: "START_DATE_DESC",
};

export type SearchResults = { results: MediaCard[]; hasNextPage: boolean };

/** With 50 of AniList's, it takes this many ids. Nobody clicks on for longer. */
const MAX_OWN = 200;

export async function searchMedia(
  kind: MediaKind,
  filters: SearchFilters,
  /** What `filters.theme` stands for. */
  theme: ThemeFilter | null = null,
  size = PAGE_SIZE,
): Promise<SearchResults> {
  // Titles match case-insensitively, so share cache entries between casings.
  const lowered = { ...filters, q: filters.q?.toLowerCase() };
  const { q, sort, page } = lowered;
  if (!q) return cachedSearch(kind, lowered, theme, { size });

  const own = (await findOwn(kind, theme, q))
    .filter(({ title }) => fitsFilters(kind, title, filters))
    .slice(0, MAX_OWN);
  const first = { ...lowered, sort: "popular", page: 1 } as const;
  let theirs: SearchResults;
  try {
    theirs = await cachedSearch(kind, first, theme, { size: MAX_IDS });
  } catch (error) {
    unstable_rethrow(error);
    if (own.length === 0 || sort !== "popular") throw error;
    console.error("Only our own list is searched now", error);
    theirs = { results: [], hasNextPage: false };
  }
  const { good, partial } = merge(q, own, theirs.results);

  if (!theirs.hasNextPage) {
    // That's everything there is.
    const all = [...good, ...partial];
    if (sort === "popular" || all.length === 0) {
      return {
        results: all.slice((page - 1) * size, page * size),
        hasNextPage: page * size < all.length,
      };
    }
    // These went through the filters and lost their spoilers already.
    const only = all.map(({ id }) => id).sort((a, b) => a - b);
    return cachedSearch(kind, { sort, page }, null, { size, only });
  }

  // Another order needs all of theirs, or the best could be missing. With more
  // than fit in one request, there's only what AniList finds.
  if (sort !== "popular") return cachedSearch(kind, lowered, theme, { size });

  // Ours, then the rest of theirs. Without ours, or whole pages of theirs could
  // be what people saw already.
  const ourPages = Math.max(1, Math.ceil(good.length / size));
  const onPage = good.slice((page - 1) * size, page * size);
  if (page < ourPages) return { results: onPage, hasNextPage: true };
  const rest = { ...lowered, page: page - ourPages + 1 };
  const without = good.map(({ id }) => id);
  try {
    const more = await cachedSearch(kind, rest, theme, {
      size,
      // AniList would read an empty list as a filter.
      without: without.length > 0 ? without : undefined,
    });
    return {
      results: [...onPage, ...more.results],
      hasNextPage: more.hasNextPage && page < lastPage(size),
    };
  } catch (error) {
    unstable_rethrow(error);
    if (onPage.length === 0) throw error;
    console.error("The rest of a search didn't load", error);
    return { results: onPage, hasNextPage: false };
  }
}

/** AniList refuses to page past 5000 entries. */
const lastPage = (size: number) => Math.floor(5000 / size);

/**
 * Puts our matches and AniList's most popular ones in order: a title's whole
 * name, then whole words and starts of them. Someone who types "lain" doesn't
 * mean every "Villain", so other parts of words are apart.
 */
function merge(
  q: string,
  own: OwnMatch[],
  theirs: MediaCard[],
): { good: MediaCard[]; partial: MediaCard[] } {
  const theirIds = new Set(theirs.map(({ id }) => id));
  const ownIds = new Set(own.map(({ title }) => title.card.id));
  const isPartial = ({ title, place }: OwnMatch) =>
    place === 2 && !theirIds.has(title.card.id);
  const cards = (matches: OwnMatch[]) => matches.map(({ title }) => title.card);
  const good = [
    ...cards(own.filter((it) => !isPartial(it))),
    ...theirs.filter(({ id }) => !ownIds.has(id)),
  ];
  const rank = titleRanker(q);
  const isExact = ({ title }: MediaCard) =>
    rank([title.romaji, title.english].filter((it) => it !== null)) === 0;
  return {
    good: [...good.filter(isExact), ...good.filter((it) => !isExact(it))],
    partial: cards(own.filter(isPartial)),
  };
}

/** What AniList would filter on, for titles we already have. */
function fitsFilters(
  kind: MediaKind,
  { card, status, season, startDate }: OwnTitle,
  filters: SearchFilters,
): boolean {
  const year = kind === "anime" ? card.seasonYear : startDate.year;
  return (
    (!filters.genre || card.genres.includes(filters.genre)) &&
    (!filters.season || season === filters.season) &&
    (!filters.year || year === filters.year) &&
    (!filters.format || card.format === filters.format) &&
    (!filters.status || status === filters.status)
  );
}

/** Only anime have a season year. */
const yearFilter = (kind: MediaKind, year: number | undefined) =>
  kind === "anime"
    ? { year }
    : { started: year === undefined ? undefined : `${year}%` };

type SearchOptions = { size?: number; only?: number[]; without?: number[] };

async function cachedSearch(
  kind: MediaKind,
  filters: SearchFilters,
  theme: ThemeFilter | null,
  { size = PAGE_SIZE, only, without }: SearchOptions = {},
): Promise<SearchResults> {
  "use cache: remote";
  cacheLife("hours");

  const { q, genre, season, year, format, status, sort, page } = filters;
  // Undefined variables are left out of the JSON, which AniList reads as
  // "don't filter on this".
  const data = await query<{
    Page: {
      pageInfo: { hasNextPage: boolean };
      media: (AnimeSummary & { tags?: MediaDetail["tags"] })[];
    };
  }>(
    `query ($page: Int, $perPage: Int, $type: MediaType, $search: String, $genre: String, $tag: [String], $fit: Int, $season: MediaSeason, $year: Int, $started: String, $format: MediaFormat, $status: MediaStatus, $sort: [MediaSort], $only: [Int], $without: [Int]) {
      Page(page: $page, perPage: $perPage) {
        pageInfo { hasNextPage }
        media(type: $type, isAdult: false, id_in: $only, id_not_in: $without, search: $search, genre: $genre, tag_in: $tag, minimumTagRank: $fit, season: $season, seasonYear: $year, startDate_like: $started, format: $format, status: $status, sort: $sort) {
          ${SUMMARY_FIELDS}
          ${theme ? "tags { name isMediaSpoiler }" : ""}
        }
      }
    }`,
    {
      page,
      perPage: size,
      type: kind.toUpperCase(),
      only,
      without,
      search: q,
      genre,
      tag: theme ? [theme.tag] : undefined,
      fit: theme?.fit,
      season,
      ...yearFilter(kind, year),
      format,
      status,
      // The id settles ties, so that nothing changes pages.
      sort: [SORT_ORDERS[sort], "ID"],
    },
  );
  if (!data) throw new Error("AniList returned no results");
  return {
    results: theme ? withoutTags(data.Page.media, theme.tag) : data.Page.media,
    hasNextPage: page < lastPage(size) && data.Page.pageInfo.hasNextPage,
  };
}

/** A page of one of the top 100s. */
export async function getTop(
  kind: MediaKind,
  filters: TopFilters,
  page: number,
): Promise<{ media: TopMedia[]; hasNextPage: boolean }> {
  "use cache: remote";
  cacheLife("hours");

  const { sort, status, format, notFormat, popularity } = filters;
  const data = await query<{
    Page: { pageInfo: { hasNextPage: boolean }; media: TopMedia[] };
  }>(
    `query ($page: Int, $perPage: Int, $type: MediaType, $sort: [MediaSort], $status: MediaStatus, $format: MediaFormat, $notFormat: MediaFormat, $popularity: Int) {
      Page(page: $page, perPage: $perPage) {
        pageInfo { hasNextPage }
        media(type: $type, isAdult: false, sort: $sort, status: $status, format: $format, format_not: $notFormat, popularity_greater: $popularity) {
          id
          title { romaji english }
          coverImage { extraLarge color }
          format
          episodes
          chapters
          startDate { year }
          averageScore
          popularity
          favourites
        }
      }
    }`,
    {
      page,
      perPage: TOP_PAGE_SIZE,
      type: kind.toUpperCase(),
      // With the id, so equal ones stay in order from page to page.
      sort: [sort, "ID"],
      status,
      format,
      notFormat,
      popularity,
    },
  );
  if (!data) throw new Error("AniList returned no list");
  return {
    media: data.Page.media,
    hasNextPage: data.Page.pageInfo.hasNextPage,
  };
}

/**
 * The one that someone most likely means by a title, if there is any. Fails
 * when there's too little of our allowance left.
 */
export async function lookUp(
  kind: MediaKind,
  q: string,
): Promise<LookedUp | null> {
  // Titles match case-insensitively, so share cache entries between casings.
  return cachedLookUp(kind, q.toLowerCase());
}

async function cachedLookUp(
  kind: MediaKind,
  q: string,
): Promise<LookedUp | null> {
  "use cache: remote";
  cacheLife("hours");

  const data = await query<{ Page: { media: LookedUp[] } }>(
    `query ($type: MediaType, $q: String) {
      Page(perPage: 25) {
        media(type: $type, isAdult: false, search: $q, sort: POPULARITY_DESC) {
          ${SUMMARY_FIELDS}
          synonyms
          startDate { year month day }
        }
      }
    }`,
    { type: kind.toUpperCase(), q },
    "some",
  );
  if (!data) throw new Error("AniList returned no results");
  return bestMatch(q, data.Page.media) ?? null;
}

const CARD_FIELDS = `
  id
  title { romaji english }
  coverImage { extraLarge color }
  format
  averageScore
  seasonYear
  genres
`;

/** With the nose and the tail of the train that's four carriages of four. */
const ROW_LENGTH = 14;

/**
 * The rows of a browse page, in the same order. It's a single request, but
 * AniList counts every row in it towards the limit.
 */
export async function getBrowseRows(
  kind: MediaKind,
  rows: BrowseRow["filters"][],
): Promise<MediaCard[][]> {
  "use cache: remote";
  cacheLife("hours");

  // Each row is a search of its own, with its number after its variables.
  const names = {
    genre: ["genre", "String"],
    season: ["season", "MediaSeason"],
    year: ["seasonYear", "Int"],
    started: ["startDate_like", "String"],
    status: ["status", "MediaStatus"],
    sort: ["sort", "[MediaSort]"],
  } as const;
  const each = Object.entries(names);
  const declared = rows.flatMap((_, i) =>
    each.map(([name, [, type]]) => `$${name}${i}: ${type}`),
  );
  const data = await query<Record<`row${number}`, { media: MediaCard[] }>>(
    `query ($type: MediaType, ${declared.join(", ")}) {
      ${rows
        .map(
          (_, i) => `row${i}: Page(perPage: ${ROW_LENGTH}) {
            media(type: $type, isAdult: false, ${each.map(([name, [filter]]) => `${filter}: $${name}${i}`).join(", ")}) { ${CARD_FIELDS} }
          }`,
        )
        .join("\n")}
    }`,
    {
      type: kind.toUpperCase(),
      ...Object.fromEntries(
        rows.flatMap(({ genre, season, year, status, sort = "popular" }, i) =>
          Object.entries({
            genre,
            season,
            status,
            ...yearFilter(kind, year),
            sort: SORT_ORDERS[sort],
          }).map(([name, value]) => [name + i, value]),
        ),
      ),
    },
  );
  if (!data) throw new Error("AniList returned no rows");
  return rows.map((_, i) => data[`row${i}`].media);
}

/** Pictures of everyone on the genre tickets, for both browse pages, by id. */
export async function getPortraits(
  ids: number[],
): Promise<Record<number, string>> {
  "use cache: remote";
  cacheLife("days");

  const data = await query<{
    Page: { characters: Pick<CharacterNode, "id" | "image">[] };
  }>(
    `query ($ids: [Int]) {
      Page(perPage: ${MAX_IDS}) { characters(id_in: $ids) { id image { large } } }
    }`,
    { ids },
  );
  // An empty answer would stay for a day.
  if (!data?.Page.characters.length) {
    throw new Error("AniList returned no characters");
  }
  return Object.fromEntries(
    data.Page.characters.flatMap(({ id, image }) => {
      const portrait = realPicture(image.large);
      return portrait ? [[id, portrait]] : [];
    }),
  );
}

/** Without spoilers, and without the tags: they're most of an answer. */
function withoutTags<T extends { tags?: MediaDetail["tags"] }>(
  media: T[],
  tag: string,
): Omit<T, "tags">[] {
  return withoutSpoilers(media, tag).map((item) => {
    const rest = { ...item };
    delete rest.tags;
    return rest;
  });
}

const THEME_PAGE = 36;
export const MAX_THEME_PAGE = Math.floor(5000 / THEME_PAGE);

/**
 * What fits one of AniList's tags well, most popular first. Pages can hold
 * fewer than 36, as those where the tag is a spoiler are left out.
 */
export async function getTheme(
  kind: MediaKind,
  tag: string,
  /** How well it has to fit, in percent. */
  fit: number,
  page: number,
): Promise<{ results: MediaCard[]; hasNextPage: boolean }> {
  "use cache: remote";
  cacheLife("hours");

  type Media = MediaCard & Pick<MediaDetail, "tags">;
  const data = await query<{ Page: PageInfo & { media: Media[] } }>(
    `query ($type: MediaType, $tag: [String], $fit: Int, $page: Int) {
      Page(page: $page, perPage: ${THEME_PAGE}) {
        pageInfo { hasNextPage }
        media(type: $type, isAdult: false, tag_in: $tag, minimumTagRank: $fit, sort: [POPULARITY_DESC, ID]) {
          ${CARD_FIELDS}
          tags { name isMediaSpoiler }
        }
      }
    }`,
    { type: kind.toUpperCase(), tag: [tag], fit, page },
  );
  if (!data) throw new Error("AniList returned no results");
  return {
    results: withoutTags(data.Page.media, tag),
    hasNextPage: page < MAX_THEME_PAGE && data.Page.pageInfo.hasNextPage,
  };
}

type OwnTitle = Pick<MediaDetail, "status" | "season"> & {
  card: MediaCard;
  /** Every name it goes by. */
  names: string[];
  startDate: { year: number | null };
};

/** How well it matches, from `titleRanker`. */
type OwnMatch = { title: OwnTitle; place: number };

/**
 * The most popular titles, or those with a tag: 200 at a time, from chunk 0.
 * Counts as 4 requests, so not when that leaves too little for the rest. The
 * popular ones can wait longer, as they load again and again.
 */
async function getOwnTitles(
  kind: MediaKind,
  theme: ThemeFilter | null,
  chunk: number,
): Promise<OwnTitle[]> {
  "use cache: remote";
  cacheLife("days");

  type Media = MediaCard &
    Pick<MediaDetail, "tags" | "status" | "season"> & {
      title: { native: string | null };
      synonyms: string[] | null;
      startDate: { year: number | null };
    };
  const pages = [1, 2, 3, 4].map((page) => chunk * 4 + page);
  const data = await query<Record<string, { media: Media[] }>>(
    `query ($type: MediaType, $tag: [String], $fit: Int) {
      ${pages
        .map(
          (page) => `page${page}: Page(page: ${page}, perPage: ${MAX_IDS}) {
            media(type: $type, isAdult: false, tag_in: $tag, minimumTagRank: $fit, sort: [POPULARITY_DESC, ID]) {
              ${CARD_FIELDS}
              title { native }
              synonyms
              status
              season
              startDate { year }
              ${theme ? "tags { name isMediaSpoiler }" : ""}
            }
          }`,
        )
        .join("\n")}
    }`,
    {
      type: kind.toUpperCase(),
      tag: theme ? [theme.tag] : undefined,
      fit: theme?.fit,
    },
    theme ? "some" : "most",
  );
  if (!data) throw new Error("AniList returned no titles");
  const media = pages.flatMap((page) => data[`page${page}`].media);
  // An empty answer would stay for a day. A theme can have no titles.
  if (!theme && media.length === 0) {
    throw new Error("AniList returned no popular titles");
  }
  return (theme ? withoutTags(media, theme.tag) : media).map(
    ({ synonyms, status, season, startDate, ...card }) => {
      const { romaji, english, native } = card.title;
      return {
        ...{ status, season, startDate },
        card: { ...card, title: { romaji, english } },
        names: [romaji, english, native, ...(synonyms ?? [])].filter(
          (it) => it !== null,
        ),
      };
    },
  );
}

/** How many times 200 of the most popular titles to look through. */
const POPULAR_CHUNKS = 3;

/** Our own titles, or as many as there's room to ask for. */
async function loadOwn(
  kind: MediaKind,
  theme: ThemeFilter | null,
): Promise<OwnTitle[]> {
  const lists = await Promise.all(
    Array.from({ length: theme ? 1 : POPULAR_CHUNKS }, (_, chunk) =>
      getOwnTitles(kind, theme, chunk).catch((error) => {
        unstable_rethrow(error);
        // Usual until all have loaded: there's not always room to ask.
        console.warn("A search misses some titles", error.message);
        return [];
      }),
    ),
  );
  return lists.flat();
}

/** Loads popular titles ahead, so that searches find them right away. */
export async function warmUpSearch(): Promise<void> {
  await Promise.all([loadOwn("anime", null), loadOwn("manga", null)]);
}

/**
 * Popular titles by part of their name, the best matches first. AniList stops
 * at whole words if it finds any: "cyber" finds "Cyber City" but not
 * "Cyberpunk". So searches look at the most popular ones themselves, and have
 * AniList add the rest. Without an answer, that's all there is.
 */
async function findOwn(
  kind: MediaKind,
  theme: ThemeFilter | null,
  q: string,
): Promise<OwnMatch[]> {
  // Titles can move from one list to the next between two requests.
  const titles = new Map(
    (await loadOwn(kind, theme)).map((it) => [it.card.id, it]),
  );
  const rank = titleRanker(q);
  return [...titles.values()]
    .flatMap((title) => {
      const place = rank(title.names);
      return place === null ? [] : [{ title, place }];
    })
    .sort((a, b) => a.place - b.place);
}

/** Titles with a tag by part of their name. */
export const searchTheme = (
  kind: MediaKind,
  tag: string,
  fit: number,
  page: number,
  q: string,
): Promise<SearchResults> =>
  searchMedia(kind, { q, sort: "popular", page }, { tag, fit }, THEME_PAGE);

/** Everything a title can be tagged with, besides our own themes. */
export async function getOtherThemes(): Promise<Theme[]> {
  "use cache: remote";
  cacheLife("days");

  const data = await query<{
    MediaTagCollection: Parameters<typeof toThemes>[0] | null;
  }>(
    `{ MediaTagCollection { name description isAdult isGeneralSpoiler } }`,
    {},
  );
  // An empty answer would stay for a day.
  if (!data?.MediaTagCollection?.length) {
    throw new Error("AniList returned no tags");
  }
  return toThemes(data.MediaTagCollection);
}

/** Well-rated and well-known titles for "Surprise me". Counts as 4 requests. */
export async function getWellRated(kind: MediaKind): Promise<number[]> {
  "use cache: remote";
  cacheLife("days");

  const pages = [1, 2, 3, 4];
  const data = await query<Record<string, { media: WellRated[] }>>(
    `query ($type: MediaType) {
      ${pages
        .map(
          (page) => `page${page}: Page(page: ${page}, perPage: ${MAX_IDS}) {
            media(type: $type, isAdult: false, averageScore_greater: 77, status_not: NOT_YET_RELEASED, sort: [POPULARITY_DESC, ID]) {
              id
              relations { edges { relationType } }
            }
          }`,
        )
        .join("\n")}
    }`,
    { type: kind.toUpperCase() },
  );
  const ids =
    data && startingPoints(pages.flatMap((page) => data[`page${page}`].media));
  // An empty answer would stay for a day.
  if (!ids?.length) throw new Error("AniList returned nothing well-rated");
  return ids;
}

type CharacterNode = {
  id: number;
  name: { full: string | null };
  image: { large: string | null };
  favourites: number;
  /** The character's most popular series of any kind, then anime only. */
  media: { nodes: { isAdult: boolean; title: Title }[] };
  anime: { nodes: { isAdult: boolean; title: Title }[] };
};

const CHARACTER_FIELDS = `
  id
  name { full }
  image { large }
  favourites
  media(sort: POPULARITY_DESC, perPage: 1) { nodes { isAdult title { romaji english } } }
  anime: media(type: ANIME, sort: POPULARITY_DESC, perPage: 1) { nodes { isAdult title { romaji english } } }
`;

/** AniList serves a "default" picture for people without one. */
function realPicture(url: string | null): string | null {
  return url && !url.includes("/default.") ? url : null;
}

type KnownCharacter = Person & { favourites: number; series: Title | null };

/** Leaves out characters who are best known from adult series. */
const toKnownCharacters = (characters: CharacterNode[]): KnownCharacter[] =>
  characters.flatMap(({ id, name, image, favourites, ...character }) => {
    const media = character.media.nodes[0];
    const anime = character.anime.nodes.find((node) => !node.isAdult);
    if (media?.isAdult || !name.full) return [];
    return {
      id,
      favourites,
      name: name.full,
      image: realPicture(image.large),
      series: (anime ?? media)?.title ?? null,
    };
  });

const isCandidate = (
  character: KnownCharacter | Candidate,
): character is Candidate =>
  character.image !== null && character.series !== null;

/** Also leaves out the ones without a portrait or a series. */
const toCandidates = (characters: CharacterNode[]): Candidate[] =>
  toKnownCharacters(characters).filter(isCandidate);

async function queryCharacters(
  filter: { page: number } | { ids: number[] },
): Promise<CharacterNode[]> {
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
  return data.Page.characters;
}

/** One page of characters, most favourited first. */
export async function getRankedCharacters(page: number): Promise<Candidate[]> {
  "use cache: remote";
  cacheLife("hours");
  return toCandidates(await queryCharacters({ page }));
}

/** Unknown ids are skipped, so this can return fewer than asked for. */
export async function sampleCharacters(ids: number[]): Promise<Candidate[]> {
  return toCandidates(await queryCharacters({ ids }));
}

/** Fetches up to MAX_IDS characters in one request, keyed by id. */
export async function getKnownCharacters(
  ids: number[],
): Promise<Map<number, KnownCharacter>> {
  if (ids.length === 0) return new Map();
  const characters = await cachedCharactersByIds(ids.toSorted((a, b) => a - b));
  return new Map(characters.map((item) => [item.id, item]));
}

/** The same, but leaves out the ones without a portrait or a series. */
export async function getCharactersByIds(
  ids: number[],
): Promise<Map<number, Candidate>> {
  const characters = await getKnownCharacters(ids);
  return new Map(
    [...characters.values()]
      .filter(isCandidate)
      .map((item) => [item.id, item] as const),
  );
}

async function cachedCharactersByIds(ids: number[]): Promise<KnownCharacter[]> {
  "use cache: remote";
  cacheLife("hours");
  return toKnownCharacters(await queryCharacters({ ids }));
}

export type Voice = Person & {
  /** Their most popular character with a portrait. */
  knownFor: Candidate | null;
};

type VoiceNode = Omit<StaffNode, "characters" | "languageV2"> & {
  characters: { nodes: CharacterNode[] };
};

/** Fetches up to MAX_IDS voice actors in one request, keyed by id. */
export async function getVoicesByIds(
  ids: number[],
): Promise<Map<number, Voice>> {
  if (ids.length === 0) return new Map();
  const voices = await cachedVoicesByIds(ids.toSorted((a, b) => a - b));
  return new Map(voices.map((item) => [item.id, item]));
}

async function cachedVoicesByIds(ids: number[]): Promise<Voice[]> {
  "use cache: remote";
  cacheLife("hours");

  const data = await query<{ Page: { staff: VoiceNode[] } }>(
    `query ($ids: [Int]) {
      Page(perPage: ${MAX_IDS}) {
        staff(id_in: $ids) {
          id
          name { full }
          image { large }
          primaryOccupations
          characters(sort: FAVOURITES_DESC, perPage: 5) { nodes { ${CHARACTER_FIELDS} } }
        }
      }
    }`,
    { ids },
  );
  if (!data) throw new Error("AniList returned no voice actors");
  return data.Page.staff.filter(hasVoiceRoles).map((staff) => ({
    id: staff.id,
    name: staff.name.full,
    image: realPicture(staff.image.large),
    knownFor: toCandidates(staff.characters.nodes)[0] ?? null,
  }));
}

/** Tells voice actors from the rest of AniList's staff, whatever else they do. */
const hasVoiceRoles = ({
  primaryOccupations,
  characters,
}: Pick<StaffNode, "primaryOccupations" | "characters">) =>
  primaryOccupations.includes("Voice Actor") || characters.nodes.length > 0;

/** The newest character id, and the favourites of the last ranked character. */
export async function getCharacterLimits(): Promise<{
  newestId: number;
  lastRankedFavourites: number;
}> {
  "use cache: remote";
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

export type PeopleResults = {
  people: (Person & { note: string })[];
  hasNextPage: boolean;
};

const PEOPLE_PER_PAGE = 50;
export const MAX_PEOPLE_PAGE = 5000 / PEOPLE_PER_PAGE;

type PageInfo = { pageInfo: { hasNextPage: boolean } };

type StaffNode = {
  id: number;
  name: { full: string };
  image: { large: string | null };
  primaryOccupations: string[];
  languageV2: string | null;
  characters: { nodes: { id: number }[] };
};

const STAFF_FIELDS = `
  id
  name { full }
  image { large }
  primaryOccupations
  languageV2
  characters(perPage: 1) { nodes { id } }
`;

const toCharacters = (nodes: CharacterNode[]): PeopleResults["people"] =>
  toCandidates(nodes).map(({ id, name, image, series }) => ({
    id,
    name,
    image,
    note: displayTitle(series),
  }));

/** Leaves out staff with other jobs. */
const toVoiceActors = (staff: StaffNode[]): PeopleResults["people"] =>
  staff
    .filter(({ primaryOccupations, characters }) =>
      // Many lesser-known people have no job listed, only roles.
      primaryOccupations.length > 0
        ? primaryOccupations.includes("Voice Actor")
        : characters.nodes.length > 0,
    )
    .map(({ id, name, image, languageV2 }) => ({
      id,
      name: name.full,
      image: realPicture(image.large),
      note: languageV2 ?? "",
    }));

const STUDIO_FIELDS = `
  id
  name
  media(sort: POPULARITY_DESC, perPage: 3) {
    nodes { isAdult title { romaji english } coverImage { extraLarge color } }
  }
`;

/** Most favourited first, or the best matches for a name. */
export async function searchCharacters(
  q: string | undefined,
  page: number,
): Promise<PeopleResults> {
  "use cache: remote";
  cacheLife("hours");

  const data = await query<{
    Page: PageInfo & { characters: CharacterNode[] };
  }>(
    `query ($q: String, $page: Int, $sort: [CharacterSort]) {
      Page(page: $page, perPage: ${PEOPLE_PER_PAGE}) {
        pageInfo { hasNextPage }
        characters(search: $q, sort: $sort) { ${CHARACTER_FIELDS} }
      }
    }`,
    { q, page, sort: q ? "SEARCH_MATCH" : "FAVOURITES_DESC" },
  );
  if (!data) throw new Error("AniList returned no characters");
  return {
    people: toCharacters(data.Page.characters),
    hasNextPage: page < MAX_PEOPLE_PAGE && data.Page.pageInfo.hasNextPage,
  };
}

/** AniList can't filter staff by job, so pages can hold fewer than 50. */
export async function searchVoiceActors(
  q: string | undefined,
  page: number,
): Promise<PeopleResults> {
  "use cache: remote";
  cacheLife("hours");

  const data = await query<{ Page: PageInfo & { staff: StaffNode[] } }>(
    `query ($q: String, $page: Int, $sort: [StaffSort]) {
      Page(page: $page, perPage: ${PEOPLE_PER_PAGE}) {
        pageInfo { hasNextPage }
        staff(search: $q, sort: $sort) { ${STAFF_FIELDS} }
      }
    }`,
    { q, page, sort: q ? "SEARCH_MATCH" : "FAVOURITES_DESC" },
  );
  if (!data) throw new Error("AniList returned no voice actors");
  return {
    people: toVoiceActors(data.Page.staff),
    hasNextPage: page < MAX_PEOPLE_PAGE && data.Page.pageInfo.hasNextPage,
  };
}

/** Studios, producers and licensors; pages can hold fewer than 50. */
export async function searchCompanies(
  q: string | undefined,
  page: number,
): Promise<PeopleResults> {
  "use cache: remote";
  cacheLife("hours");

  const data = await query<{ Page: PageInfo & { studios: StudioNode[] } }>(
    `query ($q: String, $page: Int, $sort: [StudioSort]) {
      Page(page: $page, perPage: ${PEOPLE_PER_PAGE}) {
        pageInfo { hasNextPage }
        studios(search: $q, sort: $sort) { ${STUDIO_FIELDS} }
      }
    }`,
    { q, page, sort: q ? "SEARCH_MATCH" : "FAVOURITES_DESC" },
  );
  if (!data) throw new Error("AniList returned no companies");
  return {
    people: toCompanies(data.Page.studios),
    hasNextPage: page < MAX_PEOPLE_PAGE && data.Page.pageInfo.hasNextPage,
  };
}

/** Null when it doesn't exist or is best known for adult work. */
export async function getCompany(
  id: number,
  page: number,
): Promise<CompanyDetail | null> {
  "use cache: remote";
  cacheLife("hours");

  type Media = AnimeSummary & { isAdult: boolean };
  const data = await query<{
    Studio: {
      name: string;
      isAnimationStudio: boolean;
      favourites: number;
      best: { nodes: { isAdult: boolean }[] };
      media: PageInfo & { nodes: Media[] };
    } | null;
  }>(
    `query ($id: Int, $page: Int) {
      Studio(id: $id) {
        name
        isAnimationStudio
        favourites
        best: media(sort: POPULARITY_DESC, perPage: 1) { nodes { isAdult } }
        media(sort: POPULARITY_DESC, page: $page, perPage: 24) {
          pageInfo { hasNextPage }
          nodes { isAdult ${SUMMARY_FIELDS} }
        }
      }
    }`,
    { id, page },
  );
  const studio = data?.Studio;
  const anime =
    studio && companyAnime(studio.best.nodes[0], studio.media.nodes);
  if (!studio || !anime) return null;
  return {
    id,
    name: studio.name,
    isStudio: studio.isAnimationStudio,
    favourites: studio.favourites,
    anime,
    hasNextPage: page < MAX_PEOPLE_PAGE && studio.media.pageInfo.hasNextPage,
  };
}

/** The first few results of one kind, and whether there are more. */
export type Found<T> = { items: T[]; hasMore: boolean };

export type Everything = {
  anime: Found<MediaCard>;
  manga: Found<MediaCard>;
  characters: Found<PeopleResults["people"][number]>;
  voices: Found<PeopleResults["people"][number]>;
  companies: Found<PeopleResults["people"][number]>;
};

/**
 * Searches everything AniList has in a single request. Fails when there's too
 * little of our allowance left.
 */
export async function searchEverything(
  q: string,
  limit: number,
): Promise<Everything> {
  // Names match case-insensitively, so share cache entries between casings.
  const lowered = q.toLowerCase();
  // First, as the lists would use up what this needs.
  const found = await cachedEverything(lowered, limit);
  const add = async (kind: MediaKind): Promise<Found<MediaCard>> => {
    const { items, hasMore } = found[kind];
    const own = await findOwn(kind, null, lowered);
    const { good, partial } = merge(lowered, own, items);
    const all = [...good, ...partial];
    return {
      items: all.slice(0, limit),
      hasMore: hasMore || all.length > limit,
    };
  };
  const [anime, manga] = await Promise.all([add("anime"), add("manga")]);
  return { ...found, anime, manga };
}

async function cachedEverything(q: string, limit: number): Promise<Everything> {
  "use cache: remote";
  // Longer than the rest, because it counts as five requests.
  cacheLife("days");

  const data = await query<{
    anime: PageInfo & { media: AnimeSummary[] };
    manga: PageInfo & { media: AnimeSummary[] };
    characters: PageInfo & { characters: CharacterNode[] };
    voices: PageInfo & { staff: StaffNode[] };
    companies: PageInfo & { studios: StudioNode[] };
  }>(
    // More people than are shown, as some get left out.
    `query ($q: String, $limit: Int) {
      anime: Page(perPage: $limit) {
        pageInfo { hasNextPage }
        media(type: ANIME, isAdult: false, search: $q, sort: POPULARITY_DESC) { ${SUMMARY_FIELDS} }
      }
      manga: Page(perPage: $limit) {
        pageInfo { hasNextPage }
        media(type: MANGA, isAdult: false, search: $q, sort: POPULARITY_DESC) { ${SUMMARY_FIELDS} }
      }
      characters: Page(perPage: 25) {
        pageInfo { hasNextPage }
        characters(search: $q, sort: SEARCH_MATCH) { ${CHARACTER_FIELDS} }
      }
      voices: Page(perPage: 25) {
        pageInfo { hasNextPage }
        staff(search: $q, sort: SEARCH_MATCH) { ${STAFF_FIELDS} }
      }
      companies: Page(perPage: 10) {
        pageInfo { hasNextPage }
        studios(search: $q, sort: SEARCH_MATCH) { ${STUDIO_FIELDS} }
      }
    }`,
    { q, limit },
    "some",
  );
  if (!data) throw new Error("AniList returned no results");
  const first = <T>(items: T[], { pageInfo }: PageInfo): Found<T> => ({
    items: items.slice(0, limit),
    hasMore: items.length > limit || pageInfo.hasNextPage,
  });
  return {
    anime: first(data.anime.media, data.anime),
    manga: first(data.manga.media, data.manga),
    characters: first(
      toCharacters(data.characters.characters),
      data.characters,
    ),
    voices: first(toVoiceActors(data.voices.staff), data.voices),
    companies: first(toCompanies(data.companies.studios), data.companies),
  };
}

/** Null when the character doesn't exist or is best known from adult work. */
export async function getCharacter(
  id: number,
): Promise<CharacterDetail | null> {
  "use cache: remote";
  cacheLife("hours");

  type Edge = {
    characterRole: string | null;
    node: {
      id: number;
      type: "ANIME" | "MANGA";
      isAdult: boolean;
      title: Title;
      coverImage: Cover;
    };
    voiceActors: {
      id: number;
      name: { full: string };
      image: { large: string | null };
    }[];
  };
  const data = await query<{
    Character: {
      name: { full: string; native: string | null; alternative: string[] };
      image: { large: string | null };
      description: string | null;
      gender: string | null;
      age: string | null;
      favourites: number;
      media: { edges: Edge[] };
    } | null;
  }>(
    `query ($id: Int) {
      Character(id: $id) {
        name { full native alternative }
        image { large }
        description(asHtml: false)
        gender
        age
        favourites
        media(sort: POPULARITY_DESC, perPage: 25) {
          edges {
            characterRole
            node { id type isAdult title { romaji english } coverImage { extraLarge color } }
            voiceActors(language: JAPANESE) { id name { full } image { large } }
          }
        }
      }
    }`,
    { id },
  );
  const character = data?.Character;
  if (!character || character.media.edges[0]?.node.isAdult) return null;

  const { name, image, media, ...rest } = character;
  const edges = media.edges.filter(({ node }) => !node.isAdult);
  const voices = new Map(
    edges
      .flatMap((edge) => edge.voiceActors)
      .map((actor) => [
        actor.id,
        {
          id: actor.id,
          name: actor.name.full,
          image: realPicture(actor.image.large),
        },
      ]),
  );
  return {
    ...rest,
    id,
    name: name.full,
    nativeName: name.native,
    otherNames: name.alternative.filter(Boolean),
    image: realPicture(image.large),
    appearances: edges.map(({ node, characterRole }) => ({
      id: node.id,
      kind: node.type === "ANIME" ? "anime" : "manga",
      title: node.title,
      coverImage: node.coverImage,
      role: characterRole ?? "",
    })),
    voiceActors: [...voices.values()],
  };
}

export async function getVoiceActor(
  id: number,
): Promise<VoiceActorDetail | null> {
  "use cache: remote";
  cacheLife("hours");

  const data = await query<{
    Staff: {
      name: { full: string; native: string | null };
      image: { large: string | null };
      description: string | null;
      languageV2: string | null;
      primaryOccupations: string[];
      favourites: number;
      characters: { nodes: CharacterNode[] };
    } | null;
  }>(
    `query ($id: Int) {
      Staff(id: $id) {
        name { full native }
        image { large }
        description(asHtml: false)
        languageV2
        primaryOccupations
        favourites
        characters(sort: FAVOURITES_DESC, perPage: 25) { nodes { ${CHARACTER_FIELDS} } }
      }
    }`,
    { id },
  );
  if (!data?.Staff) return null;
  const { name, image, languageV2, primaryOccupations, characters, ...rest } =
    data.Staff;
  return {
    ...rest,
    id,
    name: name.full,
    nativeName: name.native,
    image: realPicture(image.large),
    language: languageV2,
    isVoiceActor: hasVoiceRoles({ primaryOccupations, characters }),
    roles: toCandidates(characters.nodes),
  };
}

const MAX_SCHEDULE_PAGES = 5;

/** Episodes airing between two Unix times, earliest first. */
export async function getSchedule(from: number, to: number): Promise<Airing[]> {
  "use cache: remote";
  cacheLife("hours");

  return loadSchedule(from, to);
}

// In seconds.
const NEWS_AGE = 5 * 60;
const HALF_DAY = 12 * 3600;

/**
 * From half a day ago until a day from now, for when a change of plans matters.
 * Everything that needs it shares what's loaded in the same five minutes.
 */
export function getFreshSchedule(): Promise<Airing[]> {
  const now = Date.now() / 1000;
  return loadNews(Math.floor(now / NEWS_AGE) * NEWS_AGE);
}

async function loadNews(slot: number): Promise<Airing[]> {
  "use cache: remote";
  cacheLife({ stale: NEWS_AGE, revalidate: NEWS_AGE, expire: 2 * NEWS_AGE });

  return loadSchedule(slot - HALF_DAY - 1, slot + NEWS_AGE + 2 * HALF_DAY + 1);
}

async function loadSchedule(from: number, to: number): Promise<Airing[]> {
  type Schedule = {
    episode: number;
    airingAt: number;
    media: {
      id: number;
      isAdult: boolean;
      episodes: number | null;
      popularity: number | null;
      title: Title;
      coverImage: Cover;
    };
  };
  const airings: Airing[] = [];
  for (let page = 1; page <= MAX_SCHEDULE_PAGES; page++) {
    const data = await query<{
      Page: PageInfo & { airingSchedules: Schedule[] };
    }>(
      `query ($page: Int, $from: Int, $to: Int) {
        Page(page: $page, perPage: 50) {
          pageInfo { hasNextPage }
          airingSchedules(airingAt_greater: $from, airingAt_lesser: $to, sort: TIME) {
            episode
            airingAt
            media { id isAdult episodes popularity title { romaji english } coverImage { extraLarge color } }
          }
        }
      }`,
      { page, from, to },
    );
    if (!data) throw new Error("AniList returned no schedule");
    for (const { episode, airingAt, media } of data.Page.airingSchedules) {
      if (media.isAdult) continue;
      const { id, title, coverImage, episodes } = media;
      const isFinale = episode === episodes;
      const popularity = media.popularity ?? 0;
      airings.push({
        id,
        title,
        coverImage,
        episode,
        isFinale,
        airingAt,
        popularity,
      });
    }
    if (!data.Page.pageInfo.hasNextPage) break;
  }
  return airings;
}
