/** Reads lists exported from MyAnimeList, and what the browser sends of them. */
import { parseDay, partialDay } from "./finish-day.ts";
import {
  isMediaId,
  LIST_STATUSES,
  MAX_SCORE,
  type ListEntry,
  type ListStatus,
} from "./list.ts";
import type { MediaKind } from "./types.ts";

/** One request to AniList looks up this many titles at most. */
export const BATCH_SIZE = 50;

export type MalEntry = ListEntry & {
  malId: number;
  title: string;
  /** Null when unknown. */
  finishedOn: string | null;
  /** In milliseconds, or 0 when unknown, which sorts it last. */
  updatedAt: number;
};

/** What happened to some imported entries. */
export type ImportResult = {
  added: number;
  updated: number;
  /** Already on the list, so left alone. */
  kept: number;
  /** How many of the kept ones only got a missing finish date. */
  dated: number;
  /** Titles Anistub doesn't have. */
  missing: string[];
};

// Old exports use numbers. There never was a 5.
const MAL_STATUSES: Record<string, ListStatus> = {
  watching: "watching",
  reading: "watching",
  completed: "completed",
  onhold: "paused",
  dropped: "dropped",
  plantowatch: "planning",
  plantoread: "planning",
  "1": "watching",
  "2": "completed",
  "3": "paused",
  "4": "dropped",
  "6": "planning",
};

function readTag(xml: string, name: string): string {
  const match = new RegExp(
    `<${name}>\\s*(?:<!\\[CDATA\\[([\\s\\S]*?)\\]\\]>|([^<]*))\\s*</${name}>`,
  ).exec(xml);
  return (match?.[1] ?? match?.[2] ?? "").trim();
}

/** MyAnimeList writes 00 for the parts of a date someone left out. */
function readDate(value: string): number {
  if (!/^[1-9]\d{3}-\d{2}-\d{2}$/.test(value)) return 0;
  return Date.parse(value.replaceAll("-00", "-01")) || 0;
}

/** The month at least has to be there. */
function readDay(value: string): string | null {
  const [, year, month, day] = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value) ?? [];
  return partialDay(Number(year), Number(month), Number(day));
}

const MAL_TAGS = {
  anime: {
    id: "series_animedb_id",
    title: "series_title",
    progress: "my_watched_episodes",
  },
  manga: {
    id: "manga_mangadb_id",
    title: "manga_title",
    progress: "my_read_chapters",
  },
};

export type MalList = { kind: MediaKind; entries: MalEntry[] };

/** Null when it isn't a list from MyAnimeList, or an empty one. */
export function parseMalExport(xml: string): MalList | null {
  if (!xml.includes("<myanimelist>")) return null;
  const list = xml.replace(/<!--[\s\S]*?-->/g, "");
  const kind = list.includes("<manga>") ? "manga" : "anime";
  const tags = MAL_TAGS[kind];
  const blocks = list.matchAll(
    new RegExp(`<${kind}>([\\s\\S]*?)</${kind}>`, "g"),
  );
  const entries = new Map<number, MalEntry>();
  for (const [, block] of blocks) {
    const malId = Number(readTag(block, tags.id));
    const status =
      MAL_STATUSES[
        readTag(block, "my_status")
          .toLowerCase()
          .replace(/[^a-z0-9]/g, "")
      ];
    if (!isMediaId(malId) || !status) continue;
    const score = Number(readTag(block, "my_score"));
    const progress = Number(readTag(block, tags.progress));
    entries.set(malId, {
      malId,
      title: readTag(block, tags.title) || `Number ${malId}`,
      status,
      score:
        Number.isInteger(score) && score >= 1 && score <= MAX_SCORE
          ? score
          : null,
      progress: Number.isInteger(progress) && progress > 0 ? progress : 0,
      finishedOn: readDay(readTag(block, "my_finish_date")),
      updatedAt:
        readDate(readTag(block, "my_finish_date")) ||
        readDate(readTag(block, "my_start_date")),
    });
  }
  return entries.size > 0 ? { kind, entries: [...entries.values()] } : null;
}

/**
 * Checks the parts of a batch only an import has. The list entries themselves
 * still go through normalizeEntry.
 */
export function parseBatch(value: unknown): MalEntry[] | null {
  if (!Array.isArray(value) || value.length < 1 || value.length > BATCH_SIZE) {
    return null;
  }
  const isValid = value.every(
    (entry) =>
      typeof entry === "object" &&
      entry !== null &&
      isMediaId(entry.malId) &&
      typeof entry.title === "string" &&
      Number.isInteger(entry.updatedAt),
  );
  return isValid
    ? value.map((entry) => ({
        ...entry,
        finishedOn: parseDay(entry.finishedOn),
      }))
    : null;
}

/** A date from another site, which can't be in the future. */
export function importedDate(time: number, now = Date.now()): Date {
  return new Date(Math.min(Math.max(time, 0), now));
}

const ANILIST_STATUSES: Record<string, ListStatus> = {
  CURRENT: "watching",
  // Someone rewatching or rereading has finished it before.
  REPEATING: "completed",
  COMPLETED: "completed",
  PLANNING: "planning",
  PAUSED: "paused",
  DROPPED: "dropped",
};

/** AniList says 0 for "not rated". */
export function fromAniList(entry: {
  status: string | null;
  score: number | null;
  progress: number | null;
}): ListEntry | null {
  const status = ANILIST_STATUSES[entry.status ?? ""];
  if (!status) return null;
  const score = Math.round(entry.score ?? 0);
  return { status, score: score || null, progress: entry.progress ?? 0 };
}

/** Reads a username, or the address of a profile or list on AniList. */
export function parseAniListName(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const match =
    /^(?:(?:https?:\/\/)?(?:www\.)?anilist\.co\/user\/|@)?([a-z0-9]{2,20})(?:\/.*)?$/i.exec(
      value.trim(),
    );
  return match?.[1] ?? null;
}

export function countStatuses(
  entries: { status: ListStatus }[],
): { status: ListStatus; count: number }[] {
  return LIST_STATUSES.map((status) => ({
    status,
    count: entries.filter((entry) => entry.status === status).length,
  })).filter(({ count }) => count > 0);
}
