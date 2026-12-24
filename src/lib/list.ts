import { MEDIA_KINDS, type MediaKind } from "./types.ts";

export const LIST_STATUSES = [
  "watching",
  "completed",
  "planning",
  "paused",
  "dropped",
] as const;
export type ListStatus = (typeof LIST_STATUSES)[number];

const ANIME_LABELS: Record<ListStatus, string> = {
  watching: "Watching",
  completed: "Completed",
  planning: "Plan to watch",
  paused: "Paused",
  dropped: "Dropped",
};

/** Manga shares the statuses of anime, under names that fit reading. */
export const STATUS_LABELS: Record<MediaKind, Record<ListStatus, string>> = {
  anime: ANIME_LABELS,
  manga: { ...ANIME_LABELS, watching: "Reading", planning: "Plan to read" },
};

/** What progress counts: "3 episodes watched", "3 chapters read". */
export const UNITS: Record<MediaKind, { unit: string; done: string }> = {
  anime: { unit: "episode", done: "watched" },
  manga: { unit: "chapter", done: "read" },
};

/** "3 of 12 episodes", "3 episodes" without a known length, or "not started". */
export function progressLabel(
  kind: MediaKind,
  progress: number,
  length: number | null,
): string {
  const { unit } = UNITS[kind];
  if (progress === 0) return "not started";
  const total = length ? `${progress} of ${length}` : String(progress);
  return `${total} ${unit}${(length ?? progress) === 1 ? "" : "s"}`;
}

export function isMediaKind(value: unknown): value is MediaKind {
  return MEDIA_KINDS.some((kind) => kind === value);
}

/** Its episodes or chapters, or null while that isn't known. */
export function mediaLength(
  kind: MediaKind,
  media: { episodes: number | null; chapters: number | null },
): number | null {
  return kind === "anime" ? media.episodes : media.chapters;
}

/** Whether AniList says it isn't out yet, so there's nothing to rate or review. */
export function isUnreleased(media: { status: string | null }): boolean {
  return media.status === "NOT_YET_RELEASED";
}

export const MAX_SCORE = 10;
/** Above the longest-running series; only used when the total is unknown. */
const MAX_PROGRESS = 10_000;

export type ListEntry = {
  status: ListStatus;
  /** 1 to 10, or null when not rated. */
  score: number | null;
  /** Episodes watched or chapters read. */
  progress: number;
};

export const NEW_ENTRY: ListEntry = {
  status: "planning",
  score: null,
  progress: 0,
};

/**
 * An entry can change elsewhere while a form with it is open, such as on My
 * list. Takes over what's saved now, except for what was changed in the form.
 */
export function mergeEntry(
  /** What the form started with. */
  before: ListEntry,
  form: ListEntry,
  saved: ListEntry,
): ListEntry {
  return {
    status: form.status === before.status ? saved.status : form.status,
    score: form.score === before.score ? saved.score : form.score,
    progress:
      form.progress === before.progress ? saved.progress : form.progress,
  };
}

export const isSameEntry = (a: ListEntry, b: ListEntry) =>
  a.status === b.status && a.score === b.score && a.progress === b.progress;

export function isListStatus(value: unknown): value is ListStatus {
  return LIST_STATUSES.some((status) => status === value);
}

export function isMediaId(value: unknown): value is number {
  return Number.isInteger(value) && Number(value) > 0 && Number(value) < 1e9;
}

/**
 * Validates an entry sent by the browser. Progress is capped at the length,
 * and completing a series counts all of it. Something that isn't out yet can
 * only be planned.
 */
export function normalizeEntry(
  input: unknown,
  length: number | null,
  unreleased = false,
): ListEntry | null {
  if (typeof input !== "object" || input === null) return null;
  const { status, score, progress } = input as Record<string, unknown>;
  if (!isListStatus(status)) return null;
  if (
    score !== null &&
    !(
      Number.isInteger(score) &&
      Number(score) >= 1 &&
      Number(score) <= MAX_SCORE
    )
  ) {
    return null;
  }
  if (!Number.isInteger(progress) || Number(progress) < 0) return null;

  if (unreleased) return { status: "planning", score: null, progress: 0 };
  return {
    status,
    score: score as number | null,
    progress:
      status === "completed" && length
        ? length
        : Math.min(Number(progress), length ?? MAX_PROGRESS),
  };
}
