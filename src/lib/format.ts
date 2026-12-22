import type { AnimeSummary, Season, Title } from "./types";

const SEASONS: Season[] = ["WINTER", "SPRING", "SUMMER", "FALL"];
const ACRONYMS = new Set(["TV", "OVA", "ONA"]);

export type SeasonOfYear = { season: Season; year: number };

/** Anime seasons are calendar quarters: January to March is winter. */
export function currentSeason(date: Date): SeasonOfYear {
  return {
    season: SEASONS[Math.floor(date.getUTCMonth() / 3)],
    year: date.getUTCFullYear(),
  };
}

export function nextSeason({ season, year }: SeasonOfYear): SeasonOfYear {
  const index = SEASONS.indexOf(season) + 1;
  return index === SEASONS.length
    ? { season: SEASONS[0], year: year + 1 }
    : { season: SEASONS[index], year };
}

export function displayTitle(title: Title): string {
  return title.english || title.romaji || "Untitled";
}

/** NOT_YET_RELEASED -> "Not yet released", TV_SHORT -> "TV short" */
export function humanize(value: string): string {
  const words = value
    .split("_")
    .map((word) => (ACRONYMS.has(word) ? word : word.toLowerCase()))
    .join(" ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** "87%, TV" */
export function scoreSummary({
  averageScore,
  format,
}: Pick<AnimeSummary, "averageScore" | "format">): string {
  return [averageScore && `${averageScore}%`, format && humanize(format)]
    .filter(Boolean)
    .join(", ");
}

/** AniList descriptions mix in HTML tags and ~!spoiler!~ markers. */
export function plainDescription(description: string | null): string {
  if (!description) return "";
  return description
    .replace(/~![\s\S]*?!~/g, "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/?[a-z][^>]*>/gi, "")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&")
    .replace(/[ \t]*\n[ \t]*/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** "3d", "5h" or "12m" until the given Unix time; null once it has passed. */
export function timeUntil(
  airingAt: number,
  now: number = Date.now(),
): string | null {
  const minutes = Math.ceil((airingAt * 1000 - now) / 60_000);
  if (minutes <= 0) return null;
  if (minutes < 60) return `${minutes}m`;
  if (minutes < 60 * 24) return `${Math.floor(minutes / 60)}h`;
  return `${Math.floor(minutes / (60 * 24))}d`;
}
