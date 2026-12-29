"use server";

import { refresh } from "next/cache";
import { getMedia } from "./anilist";
import { getCurrentUser } from "./auth";
import { finishDay, parseDay } from "./finish-day";
import {
  isMediaId,
  isMediaKind,
  isUnreleased,
  mediaLength,
  normalizeEntry,
  type ListEntry,
} from "./list";
import {
  addPlanned,
  addProgress,
  deleteEntry,
  deletePlanned,
  getEntry,
  saveEntry,
  saveFinishedOn,
  undoProgress,
} from "./list-data";
import type { MediaKind } from "./types";

export type ListResult = { entry: ListEntry | null } | { error: string };

const SIGNED_OUT = { error: "You've been signed out. Sign in and try again." };
const FAILED = { error: "That didn't save. Please try again." };

export async function saveToList(
  kind: MediaKind,
  mediaId: number,
  input: ListEntry,
  /** What day it is there. */
  today?: string,
): Promise<ListResult> {
  const user = await getCurrentUser();
  if (!user) return SIGNED_OUT;
  if (!isMediaKind(kind) || !isMediaId(mediaId)) return FAILED;
  try {
    const media = await getMedia(kind, mediaId);
    const entry =
      media &&
      normalizeEntry(input, mediaLength(kind, media), isUnreleased(media));
    if (!entry) return FAILED;
    await saveEntry(user.id, kind, mediaId, entry, finishDay(today));
    refresh();
    return { entry };
  } catch (error) {
    console.error("Could not save a list entry", error);
    return FAILED;
  }
}

/**
 * Puts an anime on the list as "Plan to watch", or takes it off again. Never
 * touches an entry that has more in it: the page may be older than the list.
 */
export async function planToWatch(
  mediaId: number,
  isPlanned: boolean,
): Promise<ListResult> {
  const user = await getCurrentUser();
  if (!user) return SIGNED_OUT;
  if (!isMediaId(mediaId)) return FAILED;
  try {
    if (isPlanned) {
      if (!(await getMedia("anime", mediaId))) return FAILED;
      await addPlanned(user.id, "anime", mediaId);
    } else {
      await deletePlanned(user.id, mediaId);
    }
    const entry = await getEntry(user.id, mediaId);
    refresh();
    if (!isPlanned && entry) {
      return {
        error: "This one has more on your list. Change it on its page.",
      };
    }
    return { entry };
  } catch (error) {
    console.error("Could not plan to watch an anime", error);
    return FAILED;
  }
}

export async function removeFromList(mediaId: number): Promise<ListResult> {
  const user = await getCurrentUser();
  if (!user) return SIGNED_OUT;
  if (!isMediaId(mediaId)) return FAILED;
  try {
    await deleteEntry(user.id, mediaId);
    refresh();
    return { entry: null };
  } catch (error) {
    console.error("Could not remove a list entry", error);
    return FAILED;
  }
}

/** Counts one more episode as watched or chapter as read. */
export async function finishNext(
  kind: MediaKind,
  mediaId: number,
  /** What day it is there. */
  today?: string,
  /**
   * The progress they saw. When it has changed since, this only shows them what
   * it is now.
   */
  from?: number,
): Promise<ListResult> {
  const user = await getCurrentUser();
  if (!user) return SIGNED_OUT;
  if (!isMediaKind(kind) || !isMediaId(mediaId)) return FAILED;
  if (from !== undefined && !Number.isInteger(from)) return FAILED;
  try {
    const media = await getMedia(kind, mediaId);
    if (!media) return FAILED;
    if (isUnreleased(media)) return { error: "This isn't out yet." };
    const entry = await addProgress(
      user.id,
      mediaId,
      mediaLength(kind, media),
      finishDay(today),
      from,
    );
    refresh();
    return { entry };
  } catch (error) {
    console.error("Could not add progress", error);
    return FAILED;
  }
}

export async function undoFinish(
  mediaId: number,
  progress: number,
): Promise<{ error?: string }> {
  const user = await getCurrentUser();
  if (!user) return SIGNED_OUT;
  if (!isMediaId(mediaId) || !Number.isInteger(progress) || progress < 1) {
    return FAILED;
  }
  try {
    const undone = await undoProgress(user.id, mediaId, progress);
    refresh();
    return undone
      ? {}
      : { error: "This has changed since, so it can't be undone here." };
  } catch (error) {
    console.error("Could not undo progress", error);
    return FAILED;
  }
}

/** Says when something was finished, or with null that it isn't known. */
export async function setFinishedOn(
  mediaId: number,
  input: string | null,
): Promise<{ error?: string }> {
  const user = await getCurrentUser();
  if (!user) return SIGNED_OUT;
  if (!isMediaId(mediaId)) return FAILED;
  const day = parseDay(input);
  if (input !== null && !day) {
    return { error: "Pick a real date that isn't in the future." };
  }
  try {
    const saved = await saveFinishedOn(user.id, mediaId, day);
    refresh();
    return saved
      ? {}
      : { error: "This isn't completed on your list any more." };
  } catch (error) {
    console.error("Could not save when something was finished", error);
    return FAILED;
  }
}
