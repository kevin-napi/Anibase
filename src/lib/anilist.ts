import "server-only";
import { cacheLife } from "next/cache";
import { currentSeason, nextSeason } from "./format";
import type { AnimeDetail, AnimeSummary } from "./types";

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
  if (!res.ok) throw new Error(`AniList responded with ${res.status}`);
  const json: { data: T | null; errors?: { message: string }[] } =
    await res.json();
  if (json.errors?.length || !json.data) {
    throw new Error(`AniList: ${json.errors?.[0]?.message ?? "empty response"}`);
  }
  return json.data;
}

export type HomeLists = Record<
  "trending" | "airing" | "upcoming",
  AnimeSummary[]
>;

/** All home page lists in a single API request. */
export async function getHomeLists(): Promise<HomeLists> {
  "use cache";
  cacheLife("hours");

  const now = new Date();
  const current = currentSeason(now);
  const next = nextSeason(current);
  type Page = { media: AnimeSummary[] };

  const data = await query<Record<keyof HomeLists, Page>>(
    `query ($season: MediaSeason, $year: Int, $nextSeason: MediaSeason, $nextYear: Int) {
      trending: Page(perPage: 13) {
        media(type: ANIME, isAdult: false, sort: TRENDING_DESC) { ...summary }
      }
      airing: Page(perPage: 12) {
        media(type: ANIME, isAdult: false, status: RELEASING, season: $season, seasonYear: $year, sort: POPULARITY_DESC) { ...summary }
      }
      upcoming: Page(perPage: 12) {
        media(type: ANIME, isAdult: false, status: NOT_YET_RELEASED, season: $nextSeason, seasonYear: $nextYear, sort: POPULARITY_DESC) { ...summary }
      }
    }
    fragment summary on Media { ${SUMMARY_FIELDS} }`,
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
