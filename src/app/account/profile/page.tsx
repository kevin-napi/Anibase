import type { Metadata } from "next";
import Link from "next/link";
import { redirect, unstable_rethrow } from "next/navigation";
import { Suspense } from "react";
import { BanNotice } from "@/components/ban-notice";
import { ProfileForm } from "@/components/profile-form";
import {
  getKnownCharacters,
  getMediaByIds,
  getVoicesByIds,
} from "@/lib/anilist";
import { getCurrentUser } from "@/lib/auth";
import { displayTitle } from "@/lib/format";
import { getCollectionPage } from "@/lib/loot-data";
import { eachKind, type FavoriteKind } from "@/lib/profile";
import { removeProfile, type FavoriteOption } from "@/lib/profile-actions";
import { getBan } from "@/lib/ban-data";
import { getOwnProfile } from "@/lib/profile-data";

export const metadata: Metadata = { title: "Edit profile" };

export default function EditProfilePage() {
  return (
    <div className="mx-auto max-w-2xl px-4 pt-12">
      <h1 className="font-display text-4xl font-extrabold">
        Your public profile
      </h1>
      <Suspense>
        <EditProfile />
      </Suspense>
    </div>
  );
}

async function EditProfile() {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");
  const [profile, ban] = await Promise.all([
    getOwnProfile(user.id),
    getBan(user.id),
  ]);

  const { picture } = profile ?? {};
  const ids = profile?.favorites ?? eachKind((): number[] => []);
  const pictureId = picture?.from === "character" ? picture.id : null;
  let characters, media, known, voices;
  try {
    [characters, media, known, voices] = await Promise.all([
      getCollectionPage(user.id, 1),
      getMediaByIds([...new Set([...ids.anime, ...ids.manga])]),
      getKnownCharacters([
        ...new Set([...ids.characters, ...(pictureId ? [pictureId] : [])]),
      ]),
      getVoicesByIds(ids.voices),
    ]);
  } catch (error) {
    unstable_rethrow(error); // Next.js signals prerendering with errors.
    console.error(error);
    // Saving a half-loaded form would wipe the picture and favorites.
    return (
      <p role="alert" className="mt-8">
        Your pictures and favorites aren&apos;t loading right now. Try again in
        a minute.
      </p>
    );
  }

  // The current picture has to be a choice, or saving would reset it.
  const current = pictureId && known.get(pictureId);
  const choices: { id: number; name: string; image: string }[] = characters;
  if (
    current &&
    current.image &&
    !characters.some(({ id }) => id === current.id)
  ) {
    choices.unshift({ ...current, image: current.image });
  }
  const mediaOptions = (kind: "anime" | "manga") =>
    ids[kind].flatMap((id) => {
      const item = media.get(id);
      if (item?.type !== kind.toUpperCase()) return [];
      return {
        id,
        name: displayTitle(item.title),
        image: item.coverImage.extraLarge,
      };
    });
  const favorites: Record<FavoriteKind, FavoriteOption[]> = {
    anime: mediaOptions("anime"),
    manga: mediaOptions("manga"),
    characters: ids.characters.flatMap((id) => {
      const character = known.get(id);
      if (!character) return [];
      const { name, image, series } = character;
      return { id, name, image, note: series ? displayTitle(series) : "" };
    }),
    voices: ids.voices.flatMap((id) => {
      const voice = voices.get(id);
      if (!voice) return [];
      const { name, image, knownFor } = voice;
      return { id, name, image, note: knownFor?.name };
    }),
  };
  return (
    <>
      {profile && (
        <Link
          href={`/u/${profile.handle}`}
          className="mt-3 inline-block underline hover:text-accent-ink"
        >
          View your profile
        </Link>
      )}
      {ban ? (
        <div className="mt-6">
          <BanNotice ban={ban} />
        </div>
      ) : (
        <ProfileForm
          // Starts over when these change. Next.js can show an older copy of
          // this page first, and saving that would bring back what was changed,
          // such as a hidden list. The form itself keeps up with favorites.
          key={JSON.stringify(
            profile && [
              profile.handle,
              profile.name,
              profile.bio,
              profile.picture,
              profile.showList,
              profile.showCollection,
            ],
          )}
          profile={profile}
          favorites={favorites}
          loginImage={user.image}
          characters={choices.map(({ id, name, image }) => ({
            id,
            name,
            image,
          }))}
        />
      )}
      {profile && (
        <details className="mt-12">
          <summary className="cursor-pointer text-muted hover:text-fg">
            Take down your profile
          </summary>
          <p className="mt-3">
            This deletes your public page and frees your username. Your reviews
            are hidden, and friends can&apos;t see you, until you make a new
            one. Your forum posts stay, without your name. Your list and
            collection stay in your account.
          </p>
          <form action={removeProfile} className="mt-4">
            <button className="rounded-md bg-red-700 px-4 py-2 font-semibold text-white hover:bg-red-600">
              Take down my profile
            </button>
          </form>
        </details>
      )}
    </>
  );
}
