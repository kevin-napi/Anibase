import { humanize, timeUntil } from "./format.ts";
import type { MediaDetail, AnimePreview } from "./types";

/** Three lines on a ticket's stub; the middle one is printed large. */
export type Stub = { top: string; main: string; bottom: string };

const monthName = (month: number, style: "long" | "short") =>
  new Intl.DateTimeFormat("en-US", { month: style, timeZone: "UTC" }).format(
    Date.UTC(2000, month - 1),
  );

/** Where the story comes from: "original story", "from a light novel". */
export function sourceCredit(source: string | null): string | null {
  switch (source) {
    case null:
    case "OTHER":
      return null;
    case "ORIGINAL":
      return "original story";
    case "ANIME":
      return "from an anime";
    case "LIVE_ACTION":
      return "from a live-action story";
    default:
      return `from a ${humanize(source).toLowerCase()}`;
  }
}

/** The next episode of a show that is on air. */
export function airingStub(
  { nextAiringEpisode: next, episodes }: AnimePreview,
  now: number = Date.now(),
): Stub {
  if (!next) return { top: "Next episode", main: "TBA", bottom: "" };
  const wait = timeUntil(next.airingAt, now);
  return {
    top: next.episode === episodes ? "Finale" : "Episode",
    main: String(next.episode),
    bottom: wait ? `in ${wait}` : "out now",
  };
}

/** The premiere of a show that hasn't started, as precisely as it's known. */
export function premiereStub({
  startDate: { year, month, day },
  season,
  seasonYear,
}: AnimePreview): Stub {
  if (year && month && day) {
    return {
      top: monthName(month, "long"),
      main: String(day),
      bottom: String(year),
    };
  }
  if (year && month) {
    return {
      top: "Premieres",
      main: monthName(month, "short"),
      bottom: String(year),
    };
  }
  return {
    top: "Premieres",
    main: "TBA",
    bottom: season && seasonYear ? `${humanize(season)} ${seasonYear}` : "",
  };
}

/** The next episode or, before the first one, the premiere. */
export function seasonStub(anime: AnimePreview, now?: number): Stub {
  if (anime.status === "NOT_YET_RELEASED") return premiereStub(anime);
  return airingStub(anime, now);
}

/** An anime page's stub: the premiere, or once it's out, the score. */
export function detailStub(anime: MediaDetail): Stub {
  if (anime.status === "NOT_YET_RELEASED") return premiereStub(anime);
  return scoreStub(anime);
}

export function scoreStub({
  averageScore,
  status,
}: Pick<MediaDetail, "averageScore" | "status">): Stub {
  return {
    top: "AniList score",
    main: averageScore ? `${averageScore}%` : "?",
    bottom: averageScore ? humanize(status ?? "") : "No score yet",
  };
}

/** How many people on AniList have someone as a favorite: "14.7K". */
export function favouritesStub(favourites: number): Stub {
  return {
    top: "Favorite of",
    main: new Intl.NumberFormat("en-US", {
      notation: "compact",
      maximumFractionDigits: 1,
    }).format(favourites),
    bottom: "on AniList",
  };
}

/** The average rating from Anistub users. */
export function communityStub(
  score: { average: number; ratings: number } | null,
): Stub {
  if (!score) {
    return { top: "Anistub score", main: "?", bottom: "No ratings yet" };
  }
  return {
    top: "Anistub score",
    main: score.average.toFixed(1),
    bottom: `${score.ratings} ${score.ratings === 1 ? "rating" : "ratings"}`,
  };
}
