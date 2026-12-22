"use server";

import { refresh } from "next/cache";
import { getAnime } from "./anilist";
import { getCurrentUser } from "./auth";
import { isAnimeId, normalizeEntry, type ListEntry } from "./list";
import { addEpisode, deleteEntry, saveEntry, undoEpisode } from "./list-data";

export type ListResult = { entry: ListEntry | null } | { error: string };

const SIGNED_OUT = { error: "You've been signed out. Sign in and try again." };
const FAILED = { error: "That didn't save. Please try again." };

export async function saveToList(
  animeId: number,
  input: ListEntry,
): Promise<ListResult> {
  const user = await getCurrentUser();
  if (!user) return SIGNED_OUT;
  if (!isAnimeId(animeId)) return FAILED;
  try {
    const anime = await getAnime(animeId);
    const entry = anime && normalizeEntry(input, anime.episodes);
    if (!entry) return FAILED;
    await saveEntry(user.id, animeId, entry);
    refresh();
    return { entry };
  } catch (error) {
    console.error("Could not save a list entry", error);
    return FAILED;
  }
}

export async function removeFromList(animeId: number): Promise<ListResult> {
  const user = await getCurrentUser();
  if (!user) return SIGNED_OUT;
  if (!isAnimeId(animeId)) return FAILED;
  try {
    await deleteEntry(user.id, animeId);
    refresh();
    return { entry: null };
  } catch (error) {
    console.error("Could not remove a list entry", error);
    return FAILED;
  }
}

export async function watchedNextEpisode(animeId: number): Promise<ListResult> {
  const user = await getCurrentUser();
  if (!user) return SIGNED_OUT;
  if (!isAnimeId(animeId)) return FAILED;
  try {
    const anime = await getAnime(animeId);
    if (!anime) return FAILED;
    const entry = await addEpisode(user.id, animeId, anime.episodes);
    refresh();
    return { entry };
  } catch (error) {
    console.error("Could not add an episode", error);
    return FAILED;
  }
}

export async function undoWatchedEpisode(
  animeId: number,
  episode: number,
): Promise<{ error?: string }> {
  const user = await getCurrentUser();
  if (!user) return SIGNED_OUT;
  if (!isAnimeId(animeId) || !Number.isInteger(episode) || episode < 1) {
    return FAILED;
  }
  try {
    const undone = await undoEpisode(user.id, animeId, episode);
    refresh();
    return undone
      ? {}
      : { error: "This show has changed since, so it can't be undone here." };
  } catch (error) {
    console.error("Could not undo an episode", error);
    return FAILED;
  }
}
