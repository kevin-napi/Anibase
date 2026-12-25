import { humanize, outOfTen, shortDate } from "./format.ts";
import { premieresAt } from "./premiere.ts";
import type { MediaDetail, AnimePreview } from "./types";

/** Three lines on a ticket's stub; the middle one is printed large. */
export type Stub = { top: string; main: string; bottom: string };

const monthName = (month: number, style: "long" | "short") =>
  new Intl.DateTimeFormat("en-US", { month: style, timeZone: "UTC" }).format(
    Date.UTC(2000, month - 1),
  );

/** Where the story comes from: "Light novel", "Original". */
export const sourceName = (source: string | null): string | null =>
  source && source !== "OTHER" ? humanize(source) : null;

/** The premiere of a show that hasn't started, as precisely as it's known. */
export function premiereStub({
  startDate: { year, month, day },
  season,
  seasonYear,
}: Pick<AnimePreview, "startDate" | "season" | "seasonYear">): Stub {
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

type NextDate = {
  label: string;
  /** In seconds if it's a moment, as its day depends on where someone is. */
  day: string | number;
};

/** When a show's next episode airs or, before the first one, its premiere. */
export function nextDate(
  anime: AnimePreview,
  now: number = Date.now(),
): NextDate {
  if (anime.status === "NOT_YET_RELEASED") {
    const at = premieresAt(anime);
    if (at) {
      return { label: "Premieres", day: at * 1000 > now ? at : "Out now" };
    }
    const { year, month, day } = anime.startDate;
    if (year && month && day) {
      const date = new Date(Date.UTC(year, month - 1, day));
      return { label: "Premieres", day: shortDate(date, "UTC") };
    }
    const { top, main, bottom } = premiereStub(anime);
    // Only a month, only a season, or nothing.
    if (main !== "TBA") return { label: top, day: `${main} ${bottom}` };
    return { label: top, day: bottom || main };
  }
  const { nextAiringEpisode: next, episodes, format } = anime;
  if (anime.status === "FINISHED") {
    const isSeries = episodes !== null && episodes > 1;
    const label = isSeries
      ? `${episodes} episodes`
      : humanize(format ?? "ANIME");
    return { label, day: "Finished" };
  }
  if (!next) return { label: "Next episode", day: "TBA" };
  const isLast = next.episode === episodes;
  return {
    label: isLast ? `Finale, ep. ${next.episode}` : `Episode ${next.episode}`,
    day: next.airingAt * 1000 > now ? next.airingAt : "Out now",
  };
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
    main: averageScore ? outOfTen(averageScore) : "?",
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
