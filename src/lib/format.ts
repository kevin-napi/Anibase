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

/** "Fall 2026" */
export const seasonName = ({ season, year }: SeasonOfYear): string =>
  `${humanize(season)} ${year}`;

/** What the home page can show: the last three seasons, this one, the next. */
export function homeSeasons(current: SeasonOfYear): SeasonOfYear[] {
  const seasons = [nextSeason({ ...current, year: current.year - 1 })];
  while (seasons.length < 5) seasons.push(nextSeason(seasons.at(-1)!));
  return seasons;
}

/**
 * One of those by its name. A page that was opened last month may still have a
 * button for the one before.
 */
export function findHomeSeason(name: string, now: Date) {
  const lastMonth = new Date(now.getTime() - 31 * 86_400_000);
  return [now, lastMonth]
    .flatMap((date) => homeSeasons(currentSeason(date)))
    .find((season) => seasonName(season) === name);
}

export function displayTitle(title: Title): string {
  return title.english || title.romaji || "Untitled";
}

/** The first letter of a name. Emoji count as one, though they're stored as two. */
export const initial = (name: string): string =>
  ([...name][0] ?? "").toUpperCase();

/** NOT_YET_RELEASED -> "Not yet released", TV_SHORT -> "TV short" */
export function humanize(value: string): string {
  const words = value
    .split("_")
    .map((word) => (ACRONYMS.has(word) ? word : word.toLowerCase()))
    .join(" ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** An id from a URL. Null for anything that can't be an AniList id. */
export function parseId(id: string): number | null {
  return /^[1-9]\d{0,8}$/.test(id) ? Number(id) : null;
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

/** AniList text mixes in HTML, Markdown and ~!spoiler!~ markers. */
export function plainDescription(description: string | null): string {
  if (!description) return "";
  return description
    .replace(/~![\s\S]*?!~/g, "")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/(__|\*\*)(.+?)\1/g, "$2")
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

/** "3d 4h", "5h 10m" or "12m" until a Unix time; null once it has passed. */
export function timeUntil(
  airingAt: number,
  now: number = Date.now(),
): string | null {
  const total = Math.ceil((airingAt * 1000 - now) / 60_000);
  if (total <= 0) return null;
  const days = Math.floor(total / (60 * 24));
  const hours = Math.floor(total / 60) % 24;
  const minutes = total % 60;
  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${minutes}m`;
  return `${minutes}m`;
}

/** "Sat, Dec 26", where the reader is unless a time zone is given. */
export const shortDate = (date: Date, timeZone?: string): string =>
  date.toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    timeZone,
  });
