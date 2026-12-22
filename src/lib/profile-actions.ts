"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { getAnimeByIds, searchMedia } from "./anilist";
import { getCurrentUser } from "./auth";
import { banMessage } from "./ban";
import { getBan } from "./ban-data";
import { displayTitle } from "./format";
import { parseProfile } from "./profile";
import { deleteProfile, ownsCharacter, saveProfile } from "./profile-data";

const SIGNED_OUT = "You've been signed out. Sign in and try again.";

export type ProfileFormState = { error: string };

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
    const anime = await getAnimeByIds(favorites);
    if (favorites.some((id) => !anime.has(id))) {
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

export type AnimeOption = { id: number; title: string; image: string | null };

/** Title matches for the favorites picker. */
export async function findAnime(
  q: string,
): Promise<{ options: AnimeOption[] } | { error: string }> {
  if (!(await getCurrentUser())) return { error: SIGNED_OUT };
  const title = String(q).replace(/\s+/g, " ").trim().slice(0, 100);
  if (!title) return { options: [] };
  try {
    const { results } = await searchMedia("anime", {
      q: title,
      sort: "popular",
      page: 1,
    });
    return {
      options: results.slice(0, 6).map((anime) => ({
        id: anime.id,
        title: displayTitle(anime.title),
        image: anime.coverImage.extraLarge,
      })),
    };
  } catch (error) {
    console.error("Could not search for favorites", error);
    return { error: "Search isn't responding. Try again in a minute." };
  }
}
