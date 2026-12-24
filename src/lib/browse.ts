import { currentSeason } from "./format";
import { GENRES, type SearchFilters } from "./search";
import type { AnimeSummary, MediaKind } from "./types";

type Genre = (typeof GENRES)[number];

/** What the rows of the browse pages show of an anime or manga. */
export type MediaCard = Pick<
  AnimeSummary,
  | "id"
  | "title"
  | "coverImage"
  | "format"
  | "averageScore"
  | "seasonYear"
  | "genres"
>;

/** Where someone browses, instead of searching. */
export const browseHref = (kind: MediaKind) => `/${kind}`;

/**
 * The genre tickets, and the AniList id of who's on each. To change someone,
 * take the number from their address on AniList or on our own character pages.
 * The colors are in globals.css, under the genre's `tint`, and the scenery is in
 * components/genre-scene.tsx. Ecchi has no ticket on purpose.
 */
export const GENRE_TICKETS = [
  // Eren Yeager and Guts
  { genre: "Action", tint: "action", anime: 40882, manga: 422 },
  // Luffy and Thorfinn
  { genre: "Adventure", tint: "adventure", anime: 40, manga: 10138 },
  // Anya Forger and Yotsuba Koiwai
  { genre: "Comedy", tint: "comedy", anime: 138100, manga: 3568 },
  // Violet Evergarden and Shouko Nishimiya
  { genre: "Drama", tint: "drama", anime: 90169, manga: 80243 },
  // Frieren and Marcille Donato
  { genre: "Fantasy", tint: "fantasy", anime: 176754, manga: 127292 },
  // Ken Kaneki and Tomie
  { genre: "Horror", tint: "horror", anime: 87275, manga: 19174 },
  // Madoka Kaname and Sakura Kinomoto
  { genre: "Mahou Shoujo", tint: "mahou-shoujo", anime: 37832, manga: 2671 },
  // Rei Ayanami and Asuka Langley Souryuu
  { genre: "Mecha", tint: "mecha", anime: 86, manga: 94 },
  // Hitori Gotou and Nana Oosaki
  { genre: "Music", tint: "music", anime: 257562, manga: 702 },
  // Conan Edogawa and Maomao
  { genre: "Mystery", tint: "mystery", anime: 1742, manga: 126824 },
  // Lelouch Lamperouge and Johan Liebert
  { genre: "Psychological", tint: "psychological", anime: 417, manga: 719 },
  // Kaguya Shinomiya and Sawako Kuronuma
  { genre: "Romance", tint: "romance", anime: 120649, manga: 6977 },
  // Rintarou Okabe and Shoutarou Kaneda
  { genre: "Sci-Fi", tint: "sci-fi", anime: 35252, manga: 2588 },
  // Yui Hirasawa and Rei Kiriyama
  { genre: "Slice of Life", tint: "slice-of-life", anime: 19565, manga: 21044 },
  // Shouyou Hinata and Hanamichi Sakuragi
  { genre: "Sports", tint: "sports", anime: 64769, manga: 310 },
  // Yuuji Itadori and Ichigo Kurosaki
  { genre: "Supernatural", tint: "supernatural", anime: 127212, manga: 5 },
  // Light Yagami and Emma
  { genre: "Thriller", tint: "thriller", anime: 80, manga: 121725 },
] as const satisfies ({ genre: Genre; tint: string } & Record<
  MediaKind,
  number
>)[];

/** Everyone on the tickets of both pages, to look up together. */
export const TICKET_CAST: number[] = GENRE_TICKETS.flatMap((ticket) => [
  ticket.anime,
  ticket.manga,
]);

export type GenreTicket = (typeof GENRE_TICKETS)[number];
/** The name of a color in globals.css. */
export type Tint = GenreTicket["tint"];

const DAY = 86_400_000;

/**
 * Another genre every day, in UTC. Anime and manga are far apart in the list,
 * and neighbors in the alphabet don't follow each other.
 */
export function dailyGenre(kind: MediaKind, date: Date): GenreTicket {
  const day = Math.floor(date.getTime() / DAY);
  // 5 and 17 share no factor, so all genres get a turn before one returns.
  const turn = day * 5 + (kind === "manga" ? 8 : 0);
  return GENRE_TICKETS[turn % GENRE_TICKETS.length];
}

export type BrowseRow = {
  id: string;
  title: string;
  tint: Tint;
  /** Exactly what "See all" searches for, so the two always match. */
  filters: Partial<SearchFilters>;
  isRanked?: boolean;
};

/** Too little has come out in the first months of a year. */
function mangaYear(date: Date): number {
  return date.getUTCMonth() < 3
    ? date.getUTCFullYear() - 1
    : date.getUTCFullYear();
}

/** The rows of a browse page, from the top. */
export function browseRows(kind: MediaKind, date: Date): BrowseRow[] {
  const { genre, tint } = dailyGenre(kind, date);
  const year = mangaYear(date);
  const fresh: BrowseRow[] =
    kind === "anime"
      ? [
          {
            id: "season",
            title: "This season",
            tint: "sci-fi",
            // Also what's still to start, or January would begin empty.
            filters: currentSeason(date),
          },
        ]
      : [
          {
            id: "new",
            title: `Started in ${year}`,
            tint: "sci-fi",
            filters: { year },
          },
          {
            id: "finished",
            title: "Finished, no waiting for chapters",
            tint: "fantasy",
            filters: { status: "FINISHED" },
          },
        ];
  return [
    {
      id: "trending",
      title: "Trending now",
      tint: "action",
      filters: { sort: "trending" },
    },
    ...fresh,
    {
      id: "best",
      title: "Best of all time",
      tint: "comedy",
      filters: { sort: "score" },
      isRanked: true,
    },
    { id: "daily", title: `Today's genre: ${genre}`, tint, filters: { genre } },
  ];
}

/** How many different titles "Surprise me" can open within an hour. */
export const DRAW_SIZE = 12;

/** Scrambles two numbers into one, the same way every time. */
function scramble(a: number, b: number): number {
  let hash = Math.imul(a ^ Math.imul(b, 0x9e3779b1), 0x85ebca6b);
  hash ^= hash >>> 15;
  hash = Math.imul(hash, 0xc2b2ae35);
  return (hash ^ (hash >>> 13)) >>> 0;
}

/**
 * The titles "Surprise me" chooses from this hour. Opening one costs an AniList
 * request until it's cached, so clicking on and on must keep hitting the same.
 */
export function hourlyDraw(ids: number[], date: Date): number[] {
  const hour = Math.floor(date.getTime() / 3_600_000);
  return ids
    .toSorted((a, b) => scramble(a, hour) - scramble(b, hour) || a - b)
    .slice(0, DRAW_SIZE);
}

/** One of them. `random` is from 0 up to 1. */
export const pickOne = (ids: number[], random: number): number | undefined =>
  ids[Math.floor(random * ids.length)];

export type WellRated = {
  id: number;
  relations: { edges: { relationType: string }[] };
};

/** Leaves out sequels, which make no sense to start with. */
export const startingPoints = (media: WellRated[]): number[] => [
  ...new Set(
    media
      .filter(({ relations }) =>
        relations.edges.every(
          ({ relationType }) => !["PREQUEL", "PARENT"].includes(relationType),
        ),
      )
      .map(({ id }) => id),
  ),
];
