import Link from "next/link";
import { unstable_rethrow } from "next/navigation";
import { getDb } from "@/db";
import { getCurrentUser } from "@/lib/auth";
import { banMessage } from "@/lib/ban";
import { getBan } from "@/lib/ban-data";
import { getBlocked } from "@/lib/friend-data";
import { mediaLength } from "@/lib/list";
import { getEntry } from "@/lib/list-data";
import { getOwnProfile, pictureUrls } from "@/lib/profile-data";
import { canReview } from "@/lib/review";
import { sendReport } from "@/lib/review-actions";
import { countReviews, getOwnReview, getReviews } from "@/lib/review-data";
import type { MediaDetail, MediaKind } from "@/lib/types";
import { Avatar } from "./avatar";
import { ModeratorBadge } from "./moderator-badge";
import { ReportButton } from "./report-button";
import { ReviewForm } from "./review-form";
import { ReviewTicket } from "./review-ticket";

const PAGE_SIZE = 5;

type Props = {
  kind: MediaKind;
  media: MediaDetail;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

async function load(mediaId: number, requested: number) {
  const user = await getCurrentUser();
  const [total, entry, profile, own, ban, blocked] = await Promise.all([
    countReviews(mediaId),
    user && getEntry(user.id, mediaId),
    user && getOwnProfile(user.id),
    user && getOwnReview(user.id, mediaId),
    user && getBan(user.id),
    user ? getBlocked(user.id) : [],
  ]);
  const lastPage = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = Math.min(Math.max(requested, 1), lastPage);
  const reviews = await getReviews(mediaId, page, PAGE_SIZE);
  return {
    ...{ user, total, entry, profile, own, ban },
    ...{ lastPage, page, reviews },
    blocked: new Set(blocked.map(({ handle }) => handle)),
  };
}

/** What people think of an anime or manga, and a place to add to it. */
export async function Reviews({ kind, media, searchParams }: Props) {
  const requested = Math.trunc(Number((await searchParams).reviews)) || 1;
  if (!getDb()) return null;

  let data;
  try {
    data = await load(media.id, requested);
  } catch (error) {
    unstable_rethrow(error); // Next.js signals prerendering with errors.
    console.error("Could not load reviews", error);
    return null;
  }
  const { user, total, entry, profile, own, ban, blocked } = data;
  const { lastPage, page, reviews } = data;
  const pictures = await pictureUrls(reviews).catch((error) => {
    unstable_rethrow(error);
    console.error("Could not load reviewers' pictures", error);
    return [];
  });
  const href = (number: number) =>
    `/${kind}/${media.id}?reviews=${number}#reviews`;

  let prompt;
  if (ban) {
    prompt = banMessage(ban);
  } else if (own?.isRemoved) {
    prompt =
      "A moderator removed your review, so you can't post another one here.";
  } else if (!user) {
    prompt = (
      <Link
        href={`/sign-in?next=/${kind}/${media.id}`}
        className="underline hover:text-accent-ink"
      >
        Sign in to write a review
      </Link>
    );
  } else if (!own && !canReview(entry)) {
    prompt = `Put this on your list and ${kind === "anime" ? "watch" : "read"} some of it to write a review.`;
  } else if (!profile) {
    prompt = (
      <>
        Reviews are signed with your public profile.{" "}
        <Link
          href="/account/profile"
          className="underline hover:text-accent-ink"
        >
          Create yours to write one
        </Link>
      </>
    );
  }

  return (
    <section id="reviews" className="mt-14 scroll-mt-6">
      <h2 className="mb-4 font-display text-2xl font-bold">
        Reviews{total > 0 && ` (${total})`}
      </h2>
      {prompt ? (
        <>
          <p className="mb-6">{prompt}</p>
          {ban && own && !own.isRemoved && (
            <ReviewForm
              kind={kind}
              mediaId={media.id}
              saved={own}
              canOnlyDelete
            />
          )}
        </>
      ) : (
        <ReviewForm kind={kind} mediaId={media.id} saved={own} />
      )}

      {reviews.length === 0 ? (
        <p className="text-muted">No reviews yet.</p>
      ) : (
        <ul className="space-y-5">
          {reviews.map((review, index) => (
            <ReviewTicket
              key={review.handle}
              isBlocked={blocked.has(review.handle)}
              review={review}
              length={mediaLength(kind, media)}
              footer={
                review.handle !== profile?.handle && (
                  <ReportButton
                    what="review"
                    send={sendReport.bind(null, review.handle, media.id)}
                    signInHref={
                      user ? null : `/sign-in?next=/${kind}/${media.id}`
                    }
                  />
                )
              }
            >
              <Link
                href={`/u/${review.handle}`}
                className="flex w-fit max-w-full items-center gap-3 font-semibold hover:text-accent-ink"
              >
                <Avatar
                  name={review.name}
                  image={pictures[index] ?? null}
                  size={40}
                />
                <span className="truncate">{review.name}</span>
                {review.isByModerator && <ModeratorBadge />}
              </Link>
            </ReviewTicket>
          ))}
        </ul>
      )}

      {lastPage > 1 && (
        <nav
          aria-label="Review pages"
          className="mt-6 flex items-center justify-center gap-6"
        >
          {page > 1 && (
            <Link className="underline" href={href(page - 1)}>
              Newer
            </Link>
          )}
          <span className="text-muted">
            Page {page} of {lastPage}
          </span>
          {page < lastPage && (
            <Link className="underline" href={href(page + 1)}>
              Older
            </Link>
          )}
        </nav>
      )}
    </section>
  );
}
