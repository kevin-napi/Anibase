import type { Metadata } from "next";
import Link from "next/link";
import { notFound, unstable_rethrow } from "next/navigation";
import { Suspense, type ComponentProps } from "react";
import { DecisionButtons } from "@/components/decision-buttons";
import { ReviewTicket } from "@/components/review-ticket";
import { getMediaByIds } from "@/lib/anilist";
import { getCurrentUser } from "@/lib/auth";
import { displayTitle, humanize } from "@/lib/format";
import { mediaLength } from "@/lib/list";
import {
  getRemovedReviews,
  getReportedReviews,
  isModerator,
  type ModeratedReview,
} from "@/lib/report-data";
import { REASON_LABELS } from "@/lib/review";
import type { AnimeSummary } from "@/lib/types";

export const metadata: Metadata = {
  title: "Moderation",
  robots: { index: false },
};

// Together no more than getMediaByIds takes.
const REPORTED = 30;
const REMOVED = 20;

type Choices = ComponentProps<typeof DecisionButtons>["choices"];

const KEEP: Choices = [{ decision: "keep", label: "Keep it" }];
const SPOILERS: Choices = [{ decision: "spoilers", label: "Mark as spoilers" }];
const REMOVE: Choices = [{ decision: "remove", label: "Remove it" }];
const RESTORE: Choices = [{ decision: "restore", label: "Put it back" }];

export default function ModerationPage() {
  return (
    <Suspense>
      <Moderation />
    </Suspense>
  );
}

async function Moderation() {
  const user = await getCurrentUser();
  // Looks like any missing page to everyone else.
  if (!user || !(await isModerator(user.id))) notFound();

  const [reported, removed] = await Promise.all([
    getReportedReviews(REPORTED),
    getRemovedReviews(REMOVED),
  ]);
  const ids = [...reported, ...removed].map((review) => review.mediaId);
  // Reports still work without AniList, just with no titles.
  const media = await getMediaByIds([...new Set(ids)]).catch((error) => {
    unstable_rethrow(error); // Next.js signals prerendering with errors.
    console.error(error);
    return null;
  });

  return (
    <div className="mx-auto max-w-4xl px-4 pt-10 sm:px-6">
      <h1 className="font-display text-4xl font-extrabold">Reported reviews</h1>
      {reported.length === 0 ? (
        <p className="mt-6">Nothing to look at. All reports are settled.</p>
      ) : (
        <ul className="mt-6 space-y-5">
          {reported.map((review) => (
            <Case
              key={`${review.userId} ${review.mediaId}`}
              review={review}
              media={media?.get(review.mediaId)}
              reasons={review.reasons
                .map(
                  ({ reason, count }) => `${REASON_LABELS[reason]} (${count})`,
                )
                .join(", ")}
              choices={[
                ...KEEP,
                ...(review.hasSpoilers ? [] : SPOILERS),
                ...REMOVE,
              ]}
            />
          ))}
        </ul>
      )}

      {removed.length > 0 && (
        <section className="mt-14">
          <h2 className="font-display text-2xl font-bold">Removed reviews</h2>
          <p className="mt-2 text-muted">
            Only moderators see these. Their writers can&apos;t post another one
            there.
          </p>
          <ul className="mt-5 space-y-5">
            {removed.map((review) => (
              <Case
                key={`${review.userId} ${review.mediaId}`}
                review={review}
                media={media?.get(review.mediaId)}
                choices={RESTORE}
              />
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function Case({
  review,
  media,
  reasons,
  choices,
}: {
  review: ModeratedReview;
  media: AnimeSummary | undefined;
  reasons?: string;
  choices: Choices;
}) {
  const { userId, mediaId, kind, name, handle } = review;
  return (
    <ReviewTicket
      review={review}
      length={media ? mediaLength(kind, media) : null}
      footer={
        <DecisionButtons userId={userId} mediaId={mediaId} choices={choices} />
      }
    >
      {reasons && <p className="mb-3 font-semibold">{reasons}</p>}
      <h3 className="font-display text-lg leading-tight font-bold">
        <Link href={`/${kind}/${mediaId}`} className="hover:text-accent-ink">
          {media ? displayTitle(media.title) : `${humanize(kind)} ${mediaId}`}
        </Link>
      </h3>
      <p className="mt-1">
        By{" "}
        {handle ? (
          <Link
            href={`/u/${handle}`}
            className="underline hover:text-accent-ink"
          >
            {name}
          </Link>
        ) : (
          "someone without a profile"
        )}
      </p>
    </ReviewTicket>
  );
}
