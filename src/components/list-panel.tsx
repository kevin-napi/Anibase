import Link from "next/link";
import { unstable_rethrow } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { isUnreleased, mediaLength, UNITS } from "@/lib/list";
import { getCommunityScore, getEntry, getFinishedOn } from "@/lib/list-data";
import { hasUnreadAirings } from "@/lib/notification-data";
import { getDb } from "@/db";
import { communityStub } from "@/lib/ticket";
import type { MediaDetail, MediaKind } from "@/lib/types";
import { FinishDate } from "./finish-date";
import { ListEntryForm } from "./list-entry-form";
import { MarkMediaSeen } from "./mark-seen";
import { TICKET, TicketBody, TicketStub } from "./ticket";

type Props = { kind: MediaKind; media: MediaDetail };

/** The Anistub score, plus the signed-in user's own list entry. */
export async function ListPanel({ kind, media }: Props) {
  const user = await getCurrentUser();
  if (!getDb()) return null;

  let data;
  try {
    data = await Promise.all([
      getCommunityScore(media.id),
      user && getEntry(user.id, media.id),
      user && kind === "anime" && hasUnreadAirings(user.id, media.id),
      user && getFinishedOn(user.id, media.id),
    ]);
  } catch (error) {
    unstable_rethrow(error); // Next.js signals prerendering with errors.
    console.error("Could not load the list panel", error);
    return null;
  }
  const [community, entry, hasNews, finishedOn] = data;
  const unreleased = isUnreleased(media);

  return (
    <section aria-label="Your list" className={`${TICKET} mb-5`}>
      {hasNews && <MarkMediaSeen mediaId={media.id} />}
      <TicketBody>
        <div className="min-w-0 flex-1 self-center p-4">
          {user ? (
            <>
              <ListEntryForm
                kind={kind}
                mediaId={media.id}
                length={mediaLength(kind, media)}
                saved={entry}
                unreleased={unreleased}
              />
              {entry?.status === "completed" && !unreleased && (
                <FinishDate
                  key={finishedOn}
                  mediaId={media.id}
                  saved={finishedOn}
                />
              )}
            </>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p>
                {unreleased
                  ? "This isn't out yet. Put it on your list so you don't forget it."
                  : `Keep track of your ${UNITS[kind].unit}s and give this a rating.`}
              </p>
              <Link
                href={`/sign-in?next=/${kind}/${media.id}`}
                className="inline-block rounded-md bg-accent px-4 py-2 font-semibold text-ink hover:bg-fg hover:text-page"
              >
                {unreleased
                  ? "Sign in to add this to your list"
                  : "Sign in to rate and track this"}
              </Link>
            </div>
          )}
        </div>
      </TicketBody>
      <TicketStub stub={communityStub(unreleased ? null : community)} />
    </section>
  );
}
