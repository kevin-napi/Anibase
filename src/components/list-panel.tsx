import Link from "next/link";
import { unstable_rethrow } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { getCommunityScore, getEntry } from "@/lib/list-data";
import { getDb } from "@/db";
import { communityStub } from "@/lib/ticket";
import { ListEntryForm } from "./list-entry-form";
import { TICKET, TicketBody, TicketStub } from "./ticket";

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
    <section aria-label="Your list" className={`${TICKET} mb-8`}>
      <TicketBody>
        <div className="min-w-0 flex-1 p-5">
          {user ? (
            <ListEntryForm
              animeId={animeId}
              episodes={episodes}
              saved={entry}
            />
          ) : (
            <>
              <p className="mb-4">
                Keep track of your episodes and give this a rating.
              </p>
              <Link
                href={`/sign-in?next=/anime/${animeId}`}
                className="inline-block rounded-md bg-accent px-4 py-2 font-semibold text-ink hover:bg-fg hover:text-page"
              >
                Sign in to rate and track this
              </Link>
            </>
          )}
        </div>
      </TicketBody>
      <TicketStub stub={communityStub(community)} />
    </section>
  );
}
