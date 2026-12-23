import type { Metadata } from "next";
import Link from "next/link";
import { notFound, unstable_rethrow } from "next/navigation";
import { Suspense } from "react";
import { DecisionButtons } from "@/components/decision-buttons";
import { PostImages } from "@/components/post-images";
import { PostText } from "@/components/post-text";
import { ReviewTicket } from "@/components/review-ticket";
import { getMediaByIds } from "@/lib/anilist";
import { getCurrentUser } from "@/lib/auth";
import { UnbanButton } from "@/components/unban-button";
import {
  decideOnPost,
  switchTopic,
  type PostDecision,
} from "@/lib/forum-actions";
import {
  getModeratedPosts,
  getRemovedTopics,
  type ModeratedPost,
} from "@/lib/forum-data";
import { banLength } from "@/lib/ban";
import { getBannedPeople } from "@/lib/ban-data";
import { NO_PROFILE } from "@/lib/forum";
import { displayTitle, humanize } from "@/lib/format";
import { decideOnMessage, type MessageDecision } from "@/lib/message-actions";
import {
  getKeptMessages,
  getModeratedMessages,
  type KeptMessage,
  type ModeratedMessage,
} from "@/lib/message-data";
import { mediaLength } from "@/lib/list";
import { decideOnReview } from "@/lib/report-actions";
import {
  getRemovedReviews,
  getReportedReviews,
  isModerator,
  type Decision,
  type ModeratedReview,
} from "@/lib/report-data";
import { REASON_LABELS, type ReportReason } from "@/lib/review";
import type { AnimeSummary } from "@/lib/types";

export const metadata: Metadata = {
  title: "Moderation",
  robots: { index: false },
};

// Together no more than getMediaByIds takes.
const REPORTED = 30;
const REMOVED = 20;
const BANNED = 100;

type Choices = { decision: Decision; label: string }[];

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

  const [
    reported,
    removed,
    posts,
    removedPosts,
    removedTopics,
    messages,
    removedMessages,
    keptMessages,
    banned,
  ] = await Promise.all([
    getReportedReviews(REPORTED),
    getRemovedReviews(REMOVED),
    getModeratedPosts("reported", REPORTED),
    getModeratedPosts("removed", REMOVED),
    getRemovedTopics(REMOVED),
    getModeratedMessages("reported", REPORTED),
    getModeratedMessages("removed", REMOVED),
    getKeptMessages(REPORTED),
    getBannedPeople(BANNED),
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
      <h1 className="font-display text-4xl font-extrabold">Moderation</h1>

      <h2 className="mt-10 font-display text-2xl font-bold">Reported posts</h2>
      {posts.length === 0 ? (
        <p className="mt-3">No posts to look at.</p>
      ) : (
        <ul className="mt-5 space-y-5">
          {posts.map((post) => (
            <PostCase
              key={post.id}
              post={post}
              choices={[
                { decision: "keep", label: "Keep it" },
                {
                  decision: "remove",
                  label: post.isOpening ? "Remove the topic" : "Remove it",
                },
              ]}
            />
          ))}
        </ul>
      )}

      <h2 className="mt-14 font-display text-2xl font-bold">
        Reported reviews
      </h2>
      {reported.length === 0 ? (
        <p className="mt-3">No reviews to look at.</p>
      ) : (
        <ul className="mt-5 space-y-5">
          {reported.map((review) => (
            <Case
              key={`${review.userId} ${review.mediaId}`}
              review={review}
              media={media?.get(review.mediaId)}
              reasons={listReasons(review.reasons)}
              choices={[
                ...KEEP,
                ...(review.hasSpoilers ? [] : SPOILERS),
                ...REMOVE,
              ]}
            />
          ))}
        </ul>
      )}

      <h2 className="mt-14 font-display text-2xl font-bold">
        Reported messages
      </h2>
      <p className="mt-2 text-muted">
        You only see messages that someone reported, not the rest of the
        conversation.
      </p>
      {messages.length + keptMessages.length === 0 ? (
        <p className="mt-3">No messages to look at.</p>
      ) : (
        <ul className="mt-5 space-y-5">
          {messages.map((message) => (
            <MessageCase
              key={message.id}
              message={message}
              choices={[
                { decision: "keep", label: "Keep it" },
                { decision: "remove", label: "Remove it" },
              ]}
            />
          ))}
          {keptMessages.map((message) => (
            <KeptCase key={message.id} message={message} />
          ))}
        </ul>
      )}

      {banned.length > 0 && (
        <section className="mt-14">
          <h2 className="font-display text-2xl font-bold">Banned people</h2>
          <ul className="mt-5 divide-y divide-line border-y border-line">
            {banned.map(({ userId, name, reason, until }) => (
              <li
                key={userId}
                className="flex flex-wrap items-center justify-between gap-4 py-4"
              >
                <div className="min-w-0 flex-1 basis-60 wrap-anywhere">
                  <Link
                    href={`/moderation/ban/${userId}`}
                    className="font-semibold hover:text-accent-ink"
                  >
                    {name ?? NO_PROFILE}
                  </Link>
                  <p className="text-muted">
                    Banned {banLength({ reason, until })}. {reason}
                  </p>
                </div>
                <UnbanButton userId={userId} />
              </li>
            ))}
          </ul>
        </section>
      )}

      {removedTopics.length > 0 && (
        <section className="mt-14">
          <h2 className="font-display text-2xl font-bold">Removed topics</h2>
          <p className="mt-2 text-muted">
            These are about episodes, or whoever started them has deleted their
            account.
          </p>
          <ul className="mt-5 space-y-5">
            {removedTopics.map(({ id, title }) => (
              <li
                key={id}
                className="rounded-lg bg-panel p-5 shadow-[0_3px_0_var(--color-line)]"
              >
                <h3 className="mb-4 font-display text-lg leading-tight font-bold wrap-anywhere">
                  {title}
                </h3>
                <DecisionButtons
                  decide={switchTopic.bind(null, id)}
                  choices={[{ decision: "restore", label: "Put it back" }]}
                />
              </li>
            ))}
          </ul>
        </section>
      )}

      {removedPosts.length > 0 && (
        <section className="mt-14">
          <h2 className="font-display text-2xl font-bold">Removed posts</h2>
          <ul className="mt-5 space-y-5">
            {removedPosts.map((post) => (
              <PostCase
                key={post.id}
                post={post}
                choices={[{ decision: "restore", label: "Put it back" }]}
              />
            ))}
          </ul>
        </section>
      )}

      {removedMessages.length > 0 && (
        <section className="mt-14">
          <h2 className="font-display text-2xl font-bold">Removed messages</h2>
          <ul className="mt-5 space-y-5">
            {removedMessages.map((message) => (
              <MessageCase
                key={message.id}
                message={message}
                choices={[{ decision: "restore", label: "Put it back" }]}
              />
            ))}
          </ul>
        </section>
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

const listReasons = (reasons: { reason: ReportReason; count: number }[]) =>
  reasons
    .map(({ reason, count }) => `${REASON_LABELS[reason]} (${count})`)
    .join(", ");

const BanLink = ({ userId }: { userId: string }) => (
  <Link
    href={`/moderation/ban/${userId}`}
    className="underline hover:text-accent-ink"
  >
    ban
  </Link>
);

function MessageCase({
  message,
  choices,
}: {
  message: ModeratedMessage;
  choices: { decision: MessageDecision; label: string }[];
}) {
  const { id, userId, author, body, reasons } = message;
  return (
    <li className="rounded-lg bg-panel p-5 shadow-[0_3px_0_var(--color-line)]">
      {reasons.length > 0 && (
        <p className="mb-3 font-semibold">{listReasons(reasons)}</p>
      )}
      <p className="mb-3">
        By{" "}
        {author ? (
          <Link
            href={`/u/${author.handle}`}
            className="underline hover:text-accent-ink"
          >
            {author.name}
          </Link>
        ) : (
          "someone without a profile"
        )}{" "}
        (<BanLink userId={userId} />)
      </p>
      <p className="whitespace-pre-line wrap-anywhere">{body}</p>
      <div className="mt-5">
        <DecisionButtons
          decide={decideOnMessage.bind(null, id)}
          choices={choices}
        />
      </div>
    </li>
  );
}

/** A message whose conversation was deleted along with an account. */
function KeptCase({
  message: { id, userId, handle, name, body, reason },
}: {
  message: KeptMessage;
}) {
  return (
    <li className="rounded-lg bg-panel p-5 shadow-[0_3px_0_var(--color-line)]">
      <p className="mb-3 font-semibold">
        {listReasons([{ reason, count: 1 }])}
      </p>
      <p className="mb-3">
        By{" "}
        {handle ? (
          <Link
            href={`/u/${handle}`}
            className="underline hover:text-accent-ink"
          >
            {name}
          </Link>
        ) : (
          (name ?? "someone without a profile")
        )}{" "}
        {userId ? (
          <>
            (<BanLink userId={userId} />)
          </>
        ) : (
          <>
            (
            <Link
              href={`/moderation/ban/message/${id}`}
              className="underline hover:text-accent-ink"
            >
              ban
            </Link>
            )
          </>
        )}
      </p>
      <p className="whitespace-pre-line wrap-anywhere">{body}</p>
      <p className="mt-3 text-sm text-muted">
        {userId
          ? "Whoever reported this deleted their account"
          : "They deleted their account"}
        , so the conversation is gone. This copy is deleted once you&apos;re
        done with it.
      </p>
      <div className="mt-5">
        <DecisionButtons
          decide={decideOnMessage.bind(null, id)}
          choices={[{ decision: "keep", label: "Done with it" }]}
        />
      </div>
    </li>
  );
}

function PostCase({
  post,
  choices,
}: {
  post: ModeratedPost;
  choices: { decision: PostDecision; label: string }[];
}) {
  const { id, userId, author, body, images, reasons } = post;
  const { topicTitle, isOpening } = post;
  return (
    <li className="rounded-lg bg-panel p-5 shadow-[0_3px_0_var(--color-line)]">
      {reasons.length > 0 && (
        <p className="mb-3 font-semibold">{listReasons(reasons)}</p>
      )}
      <h3 className="font-display text-lg leading-tight font-bold wrap-anywhere">
        <Link href={`/forum/post/${id}`} className="hover:text-accent-ink">
          {isOpening ? topicTitle : `Reply in ${topicTitle}`}
        </Link>
      </h3>
      <p className="mt-1 mb-3">
        By{" "}
        {author ? (
          <Link
            href={`/u/${author.handle}`}
            className="underline hover:text-accent-ink"
          >
            {author.name}
          </Link>
        ) : (
          "someone without a profile"
        )}{" "}
        (<BanLink userId={userId} />)
      </p>
      <PostText body={body} />
      <PostImages images={images} by={author?.name} />
      <div className="mt-5">
        <DecisionButtons
          decide={decideOnPost.bind(null, id)}
          choices={choices}
        />
      </div>
    </li>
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
        <div className="mt-5">
          <DecisionButtons
            decide={decideOnReview.bind(null, userId, mediaId)}
            choices={choices}
          />
        </div>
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
        )}{" "}
        (<BanLink userId={userId} />)
      </p>
    </ReviewTicket>
  );
}
