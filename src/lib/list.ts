export const LIST_STATUSES = [
  "watching",
  "completed",
  "planning",
  "paused",
  "dropped",
] as const;
export type ListStatus = (typeof LIST_STATUSES)[number];

export const STATUS_LABELS: Record<ListStatus, string> = {
  watching: "Watching",
  completed: "Completed",
  planning: "Plan to watch",
  paused: "Paused",
  dropped: "Dropped",
};

export const MAX_SCORE = 10;
/** Above the longest-running anime; only used when the total is unknown. */
const MAX_PROGRESS = 10_000;

export type ListEntry = {
  status: ListStatus;
  /** 1 to 10, or null when not rated. */
  score: number | null;
  /** Episodes watched. */
  progress: number;
};

export function isListStatus(value: unknown): value is ListStatus {
  return LIST_STATUSES.some((status) => status === value);
}

export function isAnimeId(value: unknown): value is number {
  return Number.isInteger(value) && Number(value) > 0 && Number(value) < 1e9;
}

/**
 * Validates an entry sent by the browser. Progress is capped at the episode
 * count, and completing a show counts every episode as watched.
 */
export function normalizeEntry(
  input: unknown,
  episodes: number | null,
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

  return {
    status,
    score: score as number | null,
    progress:
      status === "completed" && episodes
        ? episodes
        : Math.min(Number(progress), episodes ?? MAX_PROGRESS),
  };
}
