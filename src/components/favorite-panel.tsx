import Link from "next/link";
import { unstable_rethrow } from "next/navigation";
import { getDb } from "@/db";
import { getCurrentUser } from "@/lib/auth";
import { getOwnProfile } from "@/lib/profile-data";
import { FAVORITE_LOOK, FavoriteButton, Heart } from "./favorite-button";

const PATHS = { characters: "/character", voices: "/voice-actor" };

type Props = { kind: keyof typeof PATHS; id: number; name: string };

/** The favorite button, or the way to getting one. */
export async function FavoritePanel({ kind, id, name }: Props) {
  const user = await getCurrentUser();
  if (!getDb()) return null;
  if (!user) {
    return (
      <Link
        href={`/sign-in?next=${PATHS[kind]}/${id}`}
        className={FAVORITE_LOOK}
      >
        <Heart />
        Sign in to add a favorite
      </Link>
    );
  }
  let profile;
  try {
    profile = await getOwnProfile(user.id);
  } catch (error) {
    unstable_rethrow(error); // Next.js signals prerendering with errors.
    console.error("Could not load favorites", error);
    return null;
  }
  if (!profile) {
    return (
      <Link href="/account/profile" className={FAVORITE_LOOK}>
        <Heart />
        Create your profile to add favorites
      </Link>
    );
  }
  return (
    <FavoriteButton
      kind={kind}
      id={id}
      name={name}
      isFavorite={profile.favorites[kind].includes(id)}
      handle={profile.handle}
    />
  );
}

/** Keeps its place while it loads. */
export const FavoriteSpace = () => <div className="h-10.5" />;
