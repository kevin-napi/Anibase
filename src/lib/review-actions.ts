"use server";

import { refresh } from "next/cache";
import { getMedia } from "./anilist";
import { getCurrentUser } from "./auth";
import { isMediaId, isMediaKind } from "./list";
import { getEntry } from "./list-data";
import { getOwnProfile } from "./profile-data";
import { canReview, parseReview, type ReviewInput } from "./review";
import { deleteReview, saveReview } from "./review-data";
import type { MediaKind } from "./types";

export type ReviewResult = { error?: string };

const SIGNED_OUT = { error: "You've been signed out. Sign in and try again." };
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
    const [media, entry, profile] = await Promise.all([
      getMedia(kind, mediaId),
      getEntry(user.id, mediaId),
      getOwnProfile(user.id),
    ]);
    if (!media) return FAILED;
    if (!profile) return { error: "Create your public profile first." };
    if (!canReview(entry)) {
      return { error: "You can review this once you've started it." };
    }
    await saveReview(user.id, kind, mediaId, review);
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
