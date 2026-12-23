import { STATUS_LABELS, UNITS, type ListEntry } from "./list.ts";
import { cleanText } from "./text.ts";
import type { MediaKind } from "./types.ts";

export const MIN_REVIEW = 50;
export const MAX_REVIEW = 5000;

export const REPORT_REASONS = ["spoilers", "abuse", "spam", "other"] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];

/** How many reports one person can send in 24 hours. */
export const REPORTS_PER_DAY = 20;

export const REASON_LABELS: Record<ReportReason, string> = {
  spoilers: "Spoilers without a warning",
  abuse: "Harassment or hate",
  spam: "Spam or advertising",
  other: "Something else",
};

export function isReportReason(value: unknown): value is ReportReason {
  return REPORT_REASONS.some((reason) => reason === value);
}

export type ReviewInput = { body: string; hasSpoilers: boolean };

/** Checks a submitted review. */
export function parseReview(input: unknown): ReviewInput | { error: string } {
  const { body, hasSpoilers } = (input ?? {}) as Record<string, unknown>;
  const text = cleanText(body);
  const { length } = [...text];
  if (length < MIN_REVIEW) {
    return { error: `Write at least ${MIN_REVIEW} characters.` };
  }
  if (length > MAX_REVIEW) {
    return {
      error: `Keep your review to ${MAX_REVIEW} characters. This one has ${length}.`,
    };
  }
  return { body: text, hasSpoilers: hasSpoilers === true };
}

/** Only people who have started something can review it. */
export function canReview(entry: ListEntry | null): boolean {
  return (
    entry !== null &&
    entry.status !== "planning" &&
    (entry.status === "completed" || entry.progress > 0)
  );
}

/** How far a reviewer got: "Completed", "Dropped, 3 of 12 episodes". */
export function reviewerProgress(
  kind: MediaKind,
  { status, progress }: ListEntry,
  length: number | null,
): string {
  if (status === "completed") return STATUS_LABELS[kind].completed;
  const total = length ? ` of ${length}` : "";
  const plural = (length ?? progress) === 1 ? "" : "s";
  return `${STATUS_LABELS[kind][status]}, ${progress}${total} ${UNITS[kind].unit}${plural}`;
}
