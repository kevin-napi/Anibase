export type Season = "WINTER" | "SPRING" | "SUMMER" | "FALL";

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
  season: Season | null;
  seasonYear: number | null;
  averageScore: number | null;
  genres: string[];
  /** airingAt is in Unix seconds. */
  nextAiringEpisode: { airingAt: number; episode: number } | null;
};

/** What a ticket shows on top of the summary. */
export type AnimePreview = AnimeSummary &
  Pick<AnimeDetail, "source" | "studios"> & {
    startDate: {
      year: number | null;
      month: number | null;
      day: number | null;
    };
  };

export type AnimeDetail = AnimeSummary & {
  siteUrl: string;
  status: string | null;
  duration: number | null;
  popularity: number | null;
  source: string | null;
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
