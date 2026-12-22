import Link from "next/link";
import { unstable_rethrow } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { getCommunityScore, getEntry } from "@/lib/list-data";
import { getDb } from "@/db";
import { ListEntryForm } from "./list-entry-form";

type Props = { animeId: number; episodes: number | null };

/** The Anibase score, plus the signed-in user's own entry for an anime. */
export async function ListPanel({ animeId, episodes }: Props) {
  const user = await getCurrentUser();
  if (!getDb()) return null;

  let data;
  try {
    data = await Promise.all([
      getCommunityScore(animeId),
      user && getEntry(user.id, animeId),
    ]);
  } catch (error) {
    unstable_rethrow(error); // Next.js signals prerendering with errors.
    console.error("Could not load the list panel", error);
    return null;
  }
  const [community, entry] = data;

  return (
    <section
      aria-label="Your list"
      className="mt-6 max-w-prose rounded-md border border-line bg-panel p-4"
    >
      <p className="mb-4 text-sm text-muted">
        {community ? (
          <>
            Anibase score{" "}
            <strong className="text-base text-paper">
              {community.average.toFixed(1)}
            </strong>{" "}
            from {community.ratings}{" "}
            {community.ratings === 1 ? "rating" : "ratings"}
          </>
        ) : (
          "No Anibase ratings yet"
        )}
      </p>
      {user ? (
        <ListEntryForm animeId={animeId} episodes={episodes} saved={entry} />
      ) : (
        <Link
          href={`/sign-in?next=/anime/${animeId}`}
          className="inline-block rounded-md bg-accent px-4 py-2 font-semibold text-ink hover:bg-paper"
        >
          Sign in to rate and track this
        </Link>
      )}
    </section>
  );
}
