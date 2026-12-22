import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect, unstable_rethrow } from "next/navigation";
import { Suspense } from "react";
import { AnimeCard, CARD_GRID } from "@/components/anime-card";
import { LoadError } from "@/components/load-error";
import { SimilarityBar } from "@/components/similarity-bar";
import { getAnimeByIds } from "@/lib/anilist";
import { getCurrentUser } from "@/lib/auth";
import { getOverlaps, getSharedAnime } from "@/lib/friend-data";
import { parseHandle } from "@/lib/profile";
import { getProfileByHandle } from "@/lib/profile-data";

type Props = PageProps<"/u/[handle]/shared">;

export const metadata: Metadata = {
  title: "Anime in common",
  robots: { index: false },
};

/** Fits one AniList request, and fills the grid's rows. */
const SHOWN = 48;

export default function SharedPage({ params }: Props) {
  return (
    <Suspense>
      <Shared params={params} />
    </Suspense>
  );
}

async function Shared({ params }: Pick<Props, "params">) {
  const handle = parseHandle((await params).handle);
  const user = await getCurrentUser();
  if (!handle) notFound();
  if (!user) redirect(`/sign-in?next=/u/${handle}`);
  const profile = await getProfileByHandle(handle);
  // Someone who hides their list hides this part of it too.
  if (!profile?.showList || profile.userId === user.id) notFound();

  const [overlaps, shared] = await Promise.all([
    getOverlaps(user.id, [profile.userId]),
    getSharedAnime(user.id, profile.userId, SHOWN),
  ]);
  const overlap = overlaps.get(profile.userId)!;
  let anime;
  try {
    anime = await getAnimeByIds(shared.map(({ mediaId }) => mediaId));
  } catch (error) {
    unstable_rethrow(error); // Next.js signals prerendering with errors.
    console.error(error);
    return <LoadError />;
  }

  return (
    <div className="mx-auto max-w-7xl px-4 pt-10 sm:px-6">
      <h1 className="font-display text-4xl font-extrabold wrap-anywhere">
        You and{" "}
        <Link href={`/u/${handle}`} className="hover:text-accent-ink">
          {profile.name}
        </Link>
      </h1>
      <div className="mt-6">
        <SimilarityBar overlap={overlap} name={profile.name} />
      </div>
      <p className="mt-6 max-w-prose text-muted">
        You have {overlap.shared} watched anime in common. The percentage is how
        much of your watched anime overlaps. Anime you rated differently count
        for less.
        {overlap.shared > SHOWN &&
          ` These are the ${SHOWN} you rated highest together.`}
      </p>
      {shared.length === 0 ? (
        <p className="mt-8">You haven&apos;t watched any of the same anime.</p>
      ) : (
        <div className={`mt-8 ${CARD_GRID}`}>
          {shared.flatMap(({ mediaId, yours, theirs }) => {
            const item = anime.get(mediaId);
            if (!item) return [];
            return (
              <AnimeCard
                key={mediaId}
                anime={{ ...item, genres: [] }}
                meta={`You: ${yours ?? "not rated"}. Them: ${theirs ?? "not rated"}.`}
              />
            );
          })}
        </div>
      )}
    </div>
  );
}
