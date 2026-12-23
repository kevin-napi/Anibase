export type Season = "WINTER" | "SPRING" | "SUMMER" | "FALL";

export const MEDIA_KINDS = ["anime", "manga"] as const;
/** Also the first part of its URLs: /anime/1, /manga/1. */
export type MediaKind = (typeof MEDIA_KINDS)[number];

export type Title = { romaji: string | null; english: string | null };
export type Cover = { extraLarge: string | null; color: string | null };

export type AnimeSummary = {
  id: number;
  title: Title;
  coverImage: Cover;
  bannerImage: string | null;
  description: string | null;
  format: string | null;
  episodes: number | null;
  chapters: number | null;
  season: Season | null;
  seasonYear: number | null;
  averageScore: number | null;
  genres: string[];
  /** airingAt is in Unix seconds. */
  nextAiringEpisode: { airingAt: number; episode: number } | null;
};

/** What a ticket shows on top of the summary. */
export type AnimePreview = AnimeSummary &
  Pick<MediaDetail, "source" | "studios" | "startDate">;

/** An anime or manga page. Fields that only fit the other kind are empty. */
export type MediaDetail = AnimeSummary & {
  volumes: number | null;
  staff: { edges: { role: string; node: { name: { full: string } } }[] };
  status: string | null;
  duration: number | null;
  popularity: number | null;
  source: string | null;
  startDate: { year: number | null; month: number | null; day: number | null };
  studios: { nodes: { id: number; name: string }[] };
  trailer: { id: string | null; site: string | null } | null;
  characters: {
    edges: {
      role: string;
      node: {
        id: number;
        name: { full: string };
        image: { large: string | null };
      };
      voiceActors: { id: number; name: { full: string } }[];
    }[];
  };
  relations: {
    edges: {
      relationType: string;
      node: {
        id: number;
        type: "ANIME" | "MANGA";
        isAdult: boolean;
        format: string | null;
        title: Title;
        coverImage: Cover;
      };
    }[];
  };
};

/** A character's or voice actor's name and picture. */
export type Person = { id: number; name: string; image: string | null };

/** Anime and manga someone appears in, or a voice actor's roles. */
export type Appearance = {
  id: number;
  kind: MediaKind;
  title: Title;
  coverImage: Cover;
  role: string;
};

export type CharacterDetail = Person & {
  nativeName: string | null;
  otherNames: string[];
  description: string | null;
  gender: string | null;
  age: string | null;
  favourites: number;
  appearances: Appearance[];
  voiceActors: Person[];
};

/** Whoever makes, funds or sells anime. */
export type CompanyDetail = {
  id: number;
  name: string;
  isStudio: boolean;
  favourites: number;
  /** One page of them, most popular first. */
  anime: AnimeSummary[];
  hasNextPage: boolean;
};

export type VoiceActorDetail = Person & {
  nativeName: string | null;
  description: string | null;
  language: string | null;
  favourites: number;
  /** The characters they voice, most popular first. */
  roles: (Person & { series: Title })[];
};

/** One episode on the calendar. airingAt is in Unix seconds. */
export type Airing = {
  id: number;
  title: Title;
  coverImage: Cover;
  episode: number;
  isFinale: boolean;
  airingAt: number;
  /** How many people have the anime on their AniList. */
  popularity: number;
};
