"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import {
  getCharacter,
  getKnownCharacters,
  getMediaByIds,
  getVoiceActor,
  getVoicesByIds,
  searchCharacters,
  searchMedia,
  searchVoiceActors,
} from "./anilist";
import { getCurrentUser } from "./auth";
import { banMessage } from "./ban";
import { getBan } from "./ban-data";
import { displayTitle } from "./format";
import { isMediaId } from "./list";
import { saveProfile, setFavorite } from "./passport-data";
import {
  eachKind,
  FAVORITE_NAMES,
  isFavoriteKind,
  MAX_FAVORITES,
  parseProfile,
  type FavoriteKind,
  type Favorites,
} from "./profile";
import { deleteProfile, getOwnProfile, ownsCharacter } from "./profile-data";

const SIGNED_OUT = "You've been signed out. Sign in and try again.";

export type ProfileFormState = { error: string };

/** Whether AniList has all of these, as what they should be. */
async function areAvailable(favorites: Favorites): Promise<boolean> {
  const { anime, manga, characters, voices } = favorites;
  const [media, knownCharacters, knownVoices] = await Promise.all([
    getMediaByIds([...new Set([...anime, ...manga])]),
    getKnownCharacters(characters),
    getVoicesByIds(voices),
  ]);
  return (
    anime.every((id) => media.get(id)?.type === "ANIME") &&
    manga.every((id) => media.get(id)?.type === "MANGA") &&
    characters.every((id) => knownCharacters.has(id)) &&
    voices.every((id) => knownVoices.has(id))
  );
}

export async function updateProfile(
  _previous: ProfileFormState,
  form: FormData,
): Promise<ProfileFormState> {
  const user = await getCurrentUser();
  if (!user) return { error: SIGNED_OUT };
  const profile = parseProfile(form);
  if ("error" in profile) return profile;

  try {
    const ban = await getBan(user.id);
    if (ban) return { error: banMessage(ban) };
    const { picture, favorites } = profile;
    if (
      picture.from === "character" &&
      !(await ownsCharacter(user.id, picture.id))
    ) {
      return { error: "You can only use a character from your collection." };
    }
    // What's saved was checked when it was added. Profiles leave out what has
    // gone from AniList since.
    const saved = (await getOwnProfile(user.id))?.favorites;
    const added = eachKind((kind) =>
      favorites[kind].filter((id) => !saved?.[kind].includes(id)),
    );
    if (!(await areAvailable(added))) {
      return { error: "One of those favorites isn't available any more." };
    }
    if (!(await saveProfile(user.id, profile))) {
      return { error: "Someone already has that username. Try another." };
    }
  } catch (error) {
    console.error("Could not save a profile", error);
    return { error: "That didn't save. Please try again in a minute." };
  }
  refresh(); // The header shows the profile picture.
  redirect(`/u/${profile.handle}`);
}

export async function removeProfile() {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");
  await deleteProfile(user.id);
  refresh();
  redirect("/account");
}

export type FavoriteOption = {
  id: number;
  name: string;
  /** What they're from, to tell people with the same name apart. */
  note?: string;
  image: string | null;
};

const OPTIONS = 6;

/** The best matches for the favorites picker. */
export async function findFavorites(
  kind: FavoriteKind,
  q: string,
): Promise<{ options: FavoriteOption[] } | { error: string }> {
  if (!(await getCurrentUser())) return { error: SIGNED_OUT };
  if (typeof q !== "string") return { options: [] };
  const text = q.replace(/\s+/g, " ").trim().slice(0, 100);
  if (!isFavoriteKind(kind) || !text) return { options: [] };
  try {
    return { options: (await search(kind, text)).slice(0, OPTIONS) };
  } catch (error) {
    console.error("Could not search for favorites", error);
    return { error: "Search isn't responding. Try again in a minute." };
  }
}

async function search(
  kind: FavoriteKind,
  q: string,
): Promise<FavoriteOption[]> {
  if (kind === "characters" || kind === "voices") {
    const find = kind === "characters" ? searchCharacters : searchVoiceActors;
    // In lower case, like searchMedia, to share cache entries.
    return (await find(q.toLowerCase(), 1)).people;
  }
  const { results } = await searchMedia(kind, { q, sort: "popular", page: 1 });
  return results.map(({ id, title, coverImage }) => ({
    id,
    name: displayTitle(title),
    image: coverImage.extraLarge,
  }));
}

export type FavoriteResult =
  | { isFavorite: boolean }
  /** `isFull`: they have to make room on their profile first. */
  | { error: string; isFull?: boolean };

/** The button on the pages of characters and voice actors. */
export async function changeFavorite(
  kind: "characters" | "voices",
  id: number,
  isFavorite: boolean,
): Promise<FavoriteResult> {
  const failed = { error: "That didn't save. Please try again." };
  const user = await getCurrentUser();
  if (!user) return { error: SIGNED_OUT };
  if (
    (kind !== "characters" && kind !== "voices") ||
    !isMediaId(id) ||
    typeof isFavorite !== "boolean"
  ) {
    return failed;
  }
  try {
    const ban = await getBan(user.id);
    if (ban) return { error: banMessage(ban) };
    if (isFavorite) {
      // The page just loaded the same, so this comes from the cache.
      const isAvailable =
        kind === "characters"
          ? (await getCharacter(id)) !== null
          : (await getVoiceActor(id))?.isVoiceActor;
      if (!isAvailable) return failed;
    }
    const result = await setFavorite(user.id, kind, id, isFavorite);
    if (result === "no profile") {
      return { error: "Create your public profile first." };
    }
    if (result === "full") {
      return {
        error: `You already have ${MAX_FAVORITES} favorite ${FAVORITE_NAMES[kind]}.`,
        isFull: true,
      };
    }
    refresh();
    return { isFavorite };
  } catch (error) {
    console.error("Could not change a favorite", error);
    return failed;
  }
}
