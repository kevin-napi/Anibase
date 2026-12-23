"use server";

import { refresh } from "next/cache";
import { getMedia } from "./anilist";
import { getCurrentUser } from "./auth";
import { banMessage } from "./ban";
import { getBan } from "./ban-data";
import { PostError } from "./forum-data";
import { isMediaId, isMediaKind, isUnreleased } from "./list";
import { getEntry } from "./list-data";
import { parseHandle } from "./profile";
import { getOwnProfile } from "./profile-data";
import { reportReview } from "./report-data";
import {
  canReview,
  isReportReason,
  parseReview,
  type ReportReason,
  type ReviewInput,
} from "./review";
import { deleteReview, saveReview } from "./review-data";
import type { MediaKind } from "./types";

export type ReviewResult = { error?: string };

const SIGNED_OUT = { error: "You've been signed out. Sign in and try again." };
const REMOVED = { error: "A moderator removed your review." };
const FAILED = { error: "That didn't save. Please try again." };

export async function postReview(
  kind: MediaKind,
  mediaId: number,
  input: ReviewInput,
): Promise<ReviewResult> {
  const user = await getCurrentUser();
  if (!user) return SIGNED_OUT;
  if (!isMediaKind(kind) || !isMediaId(mediaId)) return FAILED;
  const review = parseReview(input);
  if ("error" in review) return review;
  try {
    const [media, entry, profile, ban] = await Promise.all([
      getMedia(kind, mediaId),
      getEntry(user.id, mediaId),
      getOwnProfile(user.id),
      getBan(user.id),
    ]);
    if (ban) return { error: banMessage(ban) };
    if (!media) return FAILED;
    if (isUnreleased(media)) {
      return { error: "This isn't out yet, so it can't be reviewed." };
    }
    if (!profile) return { error: "Create your public profile first." };
    if (!canReview(entry)) {
      return { error: "You can review this once you've started it." };
    }
    if (!(await saveReview(user.id, kind, mediaId, review))) return REMOVED;
    refresh();
    return {};
  } catch (error) {
    console.error("Could not save a review", error);
    return FAILED;
  }
}

export async function removeReview(mediaId: number): Promise<ReviewResult> {
  const user = await getCurrentUser();
  if (!user) return SIGNED_OUT;
  if (!isMediaId(mediaId)) return FAILED;
  try {
    await deleteReview(user.id, mediaId);
    refresh();
    return {};
  } catch (error) {
    console.error("Could not delete a review", error);
    return FAILED;
  }
}

export async function sendReport(
  handle: string,
  mediaId: number,
  reason: ReportReason,
): Promise<ReviewResult> {
  const user = await getCurrentUser();
  if (!user) return SIGNED_OUT;
  const writer = parseHandle(handle);
  if (!writer || !isMediaId(mediaId) || !isReportReason(reason)) {
    return { error: "That didn't send. Please try again." };
  }
  try {
    const ban = await getBan(user.id);
    if (ban) return { error: banMessage(ban) };
    await reportReview(user.id, writer, mediaId, reason);
    return {};
  } catch (error) {
    if (error instanceof PostError) return { error: error.message };
    console.error("Could not save a report", error);
    return { error: "That didn't send. Please try again." };
  }
}
