import type { Metadata } from "next";
import Link from "next/link";
import { notFound, unstable_rethrow } from "next/navigation";
import { cache, Suspense } from "react";
import { BanNotice } from "@/components/ban-notice";
import { DecisionButtons } from "@/components/decision-buttons";
import { PostImages } from "@/components/post-images";
import { PostText } from "@/components/post-text";
import { ReviewTicket } from "@/components/review-ticket";
import { getMediaByIds, MAX_IDS } from "@/lib/anilist";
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
import { banLength, banName } from "@/lib/ban";
import { getBan, getBannedPeople, type BannedPerson } from "@/lib/ban-data";
import { NO_PROFILE } from "@/lib/forum";
import { displayTitle, humanize } from "@/lib/format";
import { getKeptPosts, type KeptImage, type KeptPost } from "@/lib/kept-data";
import { decideOnMessage, type MessageDecision } from "@/lib/message-actions";
import {
  getKeptMessages,
  getModeratedMessages,
  type KeptMessage,
  type ModeratedMessage,
} from "@/lib/message-data";
import { mediaLength } from "@/lib/list";
import { decideOnReview, finishKeptPost } from "@/lib/report-actions";
import {
  getRemovedReviews,
  getReportedReviews,
  getStaffRole,
  type Decision,
  type ModeratedReview,
} from "@/lib/report-data";
import { REASON_LABELS, type ReportReason } from "@/lib/review";
import { sanctionFor } from "@/lib/staff";
import { getStaff, mayMute } from "@/lib/staff-data";
import type { AnimeSummary, MediaKind } from "@/lib/types";

export const metadata: Metadata = {
  title: "Moderation",
  robots: { index: false },
};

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
  const role = user && (await getStaffRole(user.id));
  if (!role) notFound();

  const [
    reported,
    removed,
    posts,
    removedPosts,
    removedTopics,
    messages,
    removedMessages,
    keptMessages,
    keptPosts,
    banned,
    ban,
    canMute,
  ] = await Promise.all([
    getReportedReviews(REPORTED),
    getRemovedReviews(REMOVED),
    getModeratedPosts("reported", REPORTED),
    getModeratedPosts("removed", REMOVED),
    getRemovedTopics(REMOVED),
    getModeratedMessages("reported", REPORTED),
    getModeratedMessages("removed", REMOVED),
    getKeptMessages(REPORTED),
    getKeptPosts(REPORTED),
    getBannedPeople(BANNED),
    getBan(user.id),
    mayMute(user.id),
  ]);
  const ids = [...reported, ...removed, ...keptPosts].flatMap(
    ({ mediaId }) => mediaId ?? [],
  );
  // Reports still work without AniList, just with no titles.
  const media = await getMediaByIds([...new Set(ids)].slice(0, MAX_IDS)).catch(
    (error) => {
      unstable_rethrow(error); // Next.js signals prerendering with errors.
      console.error(error);
      return null;
    },
  );

  const titleOf = (kind: MediaKind, id: number) => {
    const found = media?.get(id);
    return found ? displayTitle(found.title) : `${humanize(kind)} ${id}`;
  };

  return (
    <div className="mx-auto max-w-4xl px-4 pt-10 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="font-display text-4xl font-extrabold">Moderation</h1>
        {role === "owner" && (
          <Link
            href="/moderation/staff"
            className="rounded-md border border-line px-4 py-2 font-semibold hover:border-accent hover:text-accent-ink"
          >
            Staff
          </Link>
        )}
      </div>
      {ban && (
        <div className="mt-6">
          <BanNotice ban={ban} />
          <p className="mt-3 text-muted">
            You can still do everything here, except decide on what you wrote
            yourself.
          </p>
        </div>
      )}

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

      {keptPosts.length > 0 && (
        <section className="mt-14">
          <h2 className="font-display text-2xl font-bold">
            Reported, then changed or deleted
          </h2>
          <p className="mt-2 text-muted">
            People changed or deleted these while a report was open, or deleted
            their account. Only moderators see the copies, which are deleted
            once you&apos;re done with them.
          </p>
          <ul className="mt-5 space-y-5">
            {keptPosts.map((post) => (
              <KeptPostCase
                key={post.id}
                post={post}
                title={
                  post.kind && post.mediaId
                    ? `Review of ${titleOf(post.kind, post.mediaId)}`
                    : `${post.isOpening ? "" : "Reply in "}${post.topicTitle}`
                }
              />
            ))}
          </ul>
        </section>
      )}

      <BanList
        title="Banned people"
        people={banned.filter(({ isMute }) => !isMute)}
        canMute={canMute}
      />
      <BanList
        title="Muted people"
        people={banned.filter(({ isMute }) => isMute)}
        canMute={canMute}
      />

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

function BanList({
  title,
  people,
  canMute,
}: {
  title: string;
  people: BannedPerson[];
  canMute: boolean;
}) {
  if (people.length === 0) return null;
  return (
    <section className="mt-14">
      <h2 className="font-display text-2xl font-bold">{title}</h2>
      <ul className="mt-5 divide-y divide-line border-y border-line">
        {people.map((person) => (
          <li
            key={person.userId}
            className="flex flex-wrap items-center justify-between gap-4 py-4"
          >
            <div className="min-w-0 flex-1 basis-60 wrap-anywhere">
              <Link
                href={`/moderation/ban/${person.userId}`}
                className="font-semibold hover:text-accent-ink"
              >
                {person.name ?? NO_PROFILE}
              </Link>
              <p className="text-muted">
                {banName(person)} {banLength(person)}. {person.reason}
              </p>
            </div>
            {(person.role === null || canMute) && (
              <UnbanButton userId={person.userId} isMute={person.isMute} />
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** What the viewer can do about someone. Asked for each item, looked up once. */
const loadSanctions = cache(async () => {
  const user = await getCurrentUser();
  const [staff, canMute] = await Promise.all([
    getStaff(),
    user !== null && mayMute(user.id),
  ]);
  const roles = new Map(staff.map(({ userId, role }) => [userId, role]));
  return (userId: string) =>
    userId === user?.id
      ? null
      : sanctionFor(roles.get(userId) ?? null, canMute);
});

async function BanLink({ userId }: { userId: string }) {
  const sanction = (await loadSanctions())(userId);
  return (
    sanction && (
      <>
        (
        <Link
          href={`/moderation/ban/${userId}`}
          className="underline hover:text-accent-ink"
        >
          {sanction}
        </Link>
        )
      </>
    )
  );
}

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
        <BanLink userId={userId} />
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

/** Who wrote something that was kept, maybe from a deleted account. */
function KeptWriter({
  writer: { userId, handle, name },
  banHref,
}: {
  writer: Pick<KeptMessage, "userId" | "handle" | "name">;
  /** Where to ban them if their account is gone. */
  banHref: string;
}) {
  return (
    <p className="mb-3 wrap-anywhere">
      By{" "}
      {handle ? (
        <Link href={`/u/${handle}`} className="underline hover:text-accent-ink">
          {name}
        </Link>
      ) : (
        (name ?? "someone without a profile")
      )}{" "}
      {userId ? (
        <BanLink userId={userId} />
      ) : (
        <>
          (
          <Link href={banHref} className="underline hover:text-accent-ink">
            ban
          </Link>
          )
        </>
      )}
    </p>
  );
}

/** A forum post or review that its writer deleted while it was reported. */
function KeptPostCase({
  post,
  title,
}: {
  post: KeptPost & { images: KeptImage[] };
  title: string;
}) {
  const { id, userId, isEdit, name, kind, body, images, reasons } = post;
  const [question, ...options] = post.poll;
  const counts = [...Map.groupBy(reasons, (reason) => reason)].map(
    ([reason, all]) => ({ reason, count: all.length }),
  );
  return (
    <li className="rounded-lg bg-panel p-5 shadow-[0_3px_0_var(--color-line)]">
      <p className="mb-3 font-semibold">{listReasons(counts)}</p>
      <h3 className="mb-1 font-display text-lg leading-tight font-bold wrap-anywhere">
        {title}
      </h3>
      <KeptWriter writer={post} banHref={`/moderation/ban/post/${id}`} />
      {kind ? (
        <p className="whitespace-pre-line wrap-anywhere">{body}</p>
      ) : (
        <PostText body={body} />
      )}
      {question && (
        <div className="mt-3 wrap-anywhere">
          <p>
            <b>Poll:</b> {question}
          </p>
          <ul className="list-disc pl-6">
            {options.map((option, i) => (
              <li key={i}>{option}</li>
            ))}
          </ul>
        </div>
      )}
      <PostImages images={images} by={name ?? undefined} />
      <p className="mt-3 text-sm text-muted">
        {!userId
          ? "They deleted their account."
          : isEdit
            ? "This is from before they changed it."
            : "They deleted this."}
        {post.pictures > images.length &&
          " There wasn't room to keep its pictures."}
      </p>
      <div className="mt-5">
        <DecisionButtons
          decide={finishKeptPost.bind(null, id)}
          choices={[{ decision: "keep", label: "Done with it" }]}
        />
      </div>
    </li>
  );
}

/** A message whose conversation was deleted along with an account. */
function KeptCase({ message }: { message: KeptMessage }) {
  const { id, userId, body, reason } = message;
  return (
    <li className="rounded-lg bg-panel p-5 shadow-[0_3px_0_var(--color-line)]">
      <p className="mb-3 font-semibold">
        {listReasons([{ reason, count: 1 }])}
      </p>
      <KeptWriter writer={message} banHref={`/moderation/ban/message/${id}`} />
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
        <BanLink userId={userId} />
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
        <BanLink userId={userId} />
      </p>
    </ReviewTicket>
  );
}
