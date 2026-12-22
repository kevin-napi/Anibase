import type { Metadata } from "next";
import Link from "next/link";
import { redirect, unstable_rethrow } from "next/navigation";
import { Suspense } from "react";
import { BanNotice } from "@/components/ban-notice";
import { ProfileForm } from "@/components/profile-form";
import { getAnimeByIds, getCharactersByIds } from "@/lib/anilist";
import { getCurrentUser } from "@/lib/auth";
import { displayTitle } from "@/lib/format";
import { getCollectionPage } from "@/lib/loot-data";
import { removeProfile } from "@/lib/profile-actions";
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
  let characters, anime, current;
  try {
    [characters, anime, current] = await Promise.all([
      getCollectionPage(user.id, 1),
      getAnimeByIds(profile?.favorites ?? []),
      picture?.from === "character"
        ? getCharactersByIds([picture.id]).then((found) =>
            found.get(picture.id),
          )
        : undefined,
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
  const choices = characters.some(({ id }) => id === current?.id)
    ? characters
    : [...(current ? [current] : []), ...characters];
  const favorites = (profile?.favorites ?? []).flatMap((id) => {
    const item = anime.get(id);
    return item
      ? [
          {
            id,
            title: displayTitle(item.title),
            image: item.coverImage.extraLarge,
          },
        ]
      : [];
  });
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
