import type { Metadata } from "next";
import Link from "next/link";
import { notFound, unstable_rethrow } from "next/navigation";
import { connection } from "next/server";
import { cache, Suspense } from "react";
import { Avatar } from "@/components/avatar";
import { BanNotice } from "@/components/ban-notice";
import { Blocked } from "@/components/blocked";
import { StaffBadge } from "@/components/staff-badge";
import { DecisionButtons } from "@/components/decision-buttons";
import { EpisodeCover, loadCovers } from "@/components/episode-cover";
import { EpisodeRating } from "@/components/episode-rating";
import { MarkSeen } from "@/components/mark-seen";
import { OwnPost } from "@/components/own-post";
import { PageLinks } from "@/components/page-links";
import { AddPoll, PollBox } from "@/components/poll-box";
import { PostImages } from "@/components/post-images";
import { PostText } from "@/components/post-text";
import { QuoteButton, ReplyForm } from "@/components/reply-form";
import { ReportButton } from "@/components/report-button";
import { ScrollToPost } from "@/components/scroll-to-post";
import { TopicTitle } from "@/components/topic-title";
import { getDb } from "@/db";
import { getCurrentUser } from "@/lib/auth";
import { getBan } from "@/lib/ban-data";
import { getBlocked } from "@/lib/friend-data";
import { parseId } from "@/lib/format";
import {
  excerpt,
  findBoard,
  lastPageOf,
  NO_PROFILE,
  pageFrom,
  POSTS_PER_PAGE,
  timeAgo,
} from "@/lib/forum";
import { decideOnPost, sendPostReport, switchTopic } from "@/lib/forum-actions";
import {
  getPoll,
  getPosts,
  getRatings,
  getTopic,
  type Post,
  type Topic,
} from "@/lib/forum-data";
import { plainText } from "@/lib/post-text";
import { getUnseen } from "@/lib/notification-data";
import { getOwnProfile, pictureUrls } from "@/lib/profile-data";
import { isModerator } from "@/lib/report-data";
import { sanctionFor } from "@/lib/staff";
import { mayMute } from "@/lib/staff-data";

type Props = PageProps<"/forum/topic/[id]">;

/** Shared by the page and its title. */
const loadTopic = cache(async (param: string) => {
  const id = parseId(param);
  await connection();
  return id && getDb() ? getTopic(id) : null;
});

const loadPosts = cache(getPosts);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const topic = await loadTopic((await params).id).catch(() => null);
  if (!topic) return { title: "Forum" };
  const [first] = await loadPosts(topic.id, 1).catch(() => []);
  const text = first?.isOpening ? plainText(first.body) : "";
  return {
    title: topic.title,
    description: text
      ? excerpt(text, [])
      : `A topic in ${findBoard(topic.board)?.name ?? "the forum"}.`,
  };
}

export default function TopicPage(props: Props) {
  return (
    <div className="mx-auto max-w-5xl px-4 pt-12 sm:px-6">
      <Suspense>
        <TopicDetails {...props} />
      </Suspense>
    </div>
  );
}

async function TopicDetails({ params, searchParams }: Props) {
  const topic = await loadTopic((await params).id);
  if (!topic) notFound();
  const { id, title, isLocked, isPinned } = topic;
  const board = findBoard(topic.board);
  const lastPage = lastPageOf(topic.posts, POSTS_PER_PAGE);
  const page = pageFrom((await searchParams).page, lastPage);

  const user = await getCurrentUser();
  const [posts, poll, profile, isStaff, canMute, ban, blocked, ratings] =
    await Promise.all([
      loadPosts(id, page),
      getPoll(id, user?.id),
      user && getOwnProfile(user.id),
      user !== null && isModerator(user.id),
      user !== null && mayMute(user.id),
      user && getBan(user.id),
      user ? getBlocked(user.id) : [],
      topic.episode && getRatings(id, user?.id),
    ]);
  const blockedIds = new Set(blocked.map(({ userId }) => userId));
  const pictures = await pictureUrls(
    posts.map(
      ({ author }) =>
        author ?? { picture: { from: "initial" }, loginImage: null },
    ),
  ).catch((error) => {
    unstable_rethrow(error); // Next.js signals prerendering with errors.
    console.error("Could not load posters' pictures", error);
    return [];
  });

  const unseen = user
    ? await getUnseen(
        user.id,
        posts.map((post) => post.id),
      )
    : [];

  const signInHref = user ? null : `/sign-in?next=/forum/topic/${id}`;
  const isOwner = user !== null && user.id === topic.userId;
  const pages = (label: string) => (
    <PageLinks
      page={page}
      lastPage={lastPage}
      label={label}
      href={(number) => `/forum/topic/${id}?page=${number}`}
    />
  );

  return (
    <>
      {unseen.length > 0 && <MarkSeen postIds={unseen} />}
      <p>
        <Link href="/forum" className="underline hover:text-accent-ink">
          Forum
        </Link>
        {board && (
          <>
            {" / "}
            <Link
              href={`/forum/${board.id}`}
              className="underline hover:text-accent-ink"
            >
              {board.name}
            </Link>
          </>
        )}
      </p>
      <TopicTitle
        key={title}
        topicId={id}
        title={title}
        canEdit={!ban && (isStaff || (isOwner && !isLocked))}
      />

      {/* Muted staff leave their own topics to others. */}
      {isStaff && !(ban && isOwner) && (
        <div className="mt-5">
          <DecisionButtons
            decide={switchTopic.bind(null, id)}
            choices={[
              isPinned
                ? { decision: "unpin", label: "Unpin" }
                : { decision: "pin", label: "Pin" },
              isLocked
                ? { decision: "unlock", label: "Reopen topic" }
                : { decision: "lock", label: "Close topic" },
              // Otherwise that's done at the opening post.
              ...(topic.userId === null
                ? [{ decision: "remove" as const, label: "Remove topic" }]
                : []),
            ]}
          />
        </div>
      )}

      {topic.episode && (
        <div className="mt-6 flex max-w-2xl overflow-hidden rounded-lg bg-panel shadow-[0_3px_0_var(--color-line)]">
          <EpisodeCover
            mediaId={topic.episode.mediaId}
            covers={loadCovers([topic.episode.mediaId])}
            sizes="96px"
            className="min-h-32 w-24"
          />
          <div className="min-w-0 flex-1 self-center p-4">
            <p>
              Aired {timeAgo(topic.createdAt, new Date())}. Spoilers for this
              episode are fine here. Cover up anything from later ones or the
              manga.
            </p>
            <Link
              href={`/anime/${topic.episode.mediaId}`}
              className="mt-2 inline-block underline hover:text-accent-ink"
            >
              About the anime
            </Link>
          </div>
        </div>
      )}

      {ratings && (
        <EpisodeRating
          topicId={id}
          ratings={ratings}
          isClosed={isLocked}
          signInHref={signInHref}
        />
      )}

      <div className="mt-8 space-y-6">
        {poll ? (
          <PollBox
            // Starts over when a vote is counted or the poll closes.
            key={`${poll.choice} ${poll.isClosed} ${isLocked}`}
            topicId={id}
            // Closing a topic closes its poll too, until it's reopened.
            poll={{ ...poll, isClosed: poll.isClosed || isLocked }}
            signInHref={signInHref}
            isOwner={isOwner && !isLocked}
          />
        ) : (
          isOwner && !isLocked && <AddPoll topicId={id} />
        )}
        {pages("Pages, above the posts")}
        {posts.length === 0 && <p>What did you think of it? Go first.</p>}
        <ol className="space-y-5">
          {posts.map((post, index) => (
            <PostCard
              key={post.id}
              post={post}
              number={(page - 1) * POSTS_PER_PAGE + index + 1}
              picture={pictures[index] ?? null}
              topic={topic}
              userId={user?.id}
              canReply={profile !== null && !isLocked && !ban}
              isBlocked={blockedIds.has(post.userId)}
              isStaff={isStaff}
              canMute={canMute}
              signInHref={signInHref}
            />
          ))}
        </ol>
        <ScrollToPost postIds={posts.map((post) => post.id)} />
        {pages("Pages")}
        {isLocked ? (
          <p>This topic is closed for new replies.</p>
        ) : ban ? (
          <BanNotice ban={ban} />
        ) : profile ? (
          <ReplyForm topicId={id} />
        ) : (
          <p>
            {!user && (
              <Link
                href={signInHref!}
                className="underline hover:text-accent-ink"
              >
                Sign in to reply
              </Link>
            )}
            {user && (
              <>
                Posts are signed with your public profile.{" "}
                <Link
                  href="/account/profile"
                  className="underline hover:text-accent-ink"
                >
                  Create yours to reply
                </Link>
              </>
            )}
          </p>
        )}
      </div>
    </>
  );
}

function PostCard({
  post,
  number,
  picture,
  topic,
  userId,
  canReply,
  isBlocked,
  isStaff,
  canMute,
  signInHref,
}: {
  post: Post;
  number: number;
  picture: string | null;
  topic: Topic;
  userId: string | undefined;
  canReply: boolean;
  isBlocked: boolean;
  isStaff: boolean;
  canMute: boolean;
  signInHref: string | null;
}) {
  const { id, author, body, images, isOpening, isRemoved } = post;
  const isOwn = post.userId === userId;
  const sanction = isStaff && !isOwn ? sanctionFor(post.role, canMute) : null;
  const now = new Date();
  const name = author?.name ?? NO_PROFILE;
  const content = (
    <>
      <PostText body={body} />
      <PostImages images={images} by={author?.name} />
    </>
  );

  return (
    <li
      id={`post-${id}`}
      className="scroll-mt-6 rounded-lg bg-panel shadow-[0_3px_0_var(--color-line)] target:outline-3 target:outline-accent sm:flex"
    >
      <div className="flex items-center gap-3 border-b-2 border-dashed border-line p-4 sm:w-44 sm:shrink-0 sm:flex-col sm:items-center sm:border-r-2 sm:border-b-0 sm:pt-6 sm:text-center">
        <span className="shrink-0">
          <Avatar name={name} image={picture} size={56} />
        </span>
        <div className="max-w-full min-w-0">
          {author ? (
            <Link
              href={`/u/${author.handle}`}
              className="font-semibold wrap-anywhere hover:text-accent-ink"
            >
              {name}
            </Link>
          ) : (
            <span className="text-muted">{name}</span>
          )}
          {author && post.role && (
            <p className="my-1">
              <StaffBadge role={post.role} />
            </p>
          )}
          {post.userId === topic.userId && (
            <p className="text-sm text-muted">Started this topic</p>
          )}
          {sanction && (
            <Link
              href={`/moderation/ban/${post.userId}`}
              className="text-sm text-muted underline hover:text-accent-ink"
            >
              {sanction === "mute" ? "Mute" : "Ban"}
            </Link>
          )}
        </div>
      </div>

      <div className="min-w-0 flex-1 p-4 sm:p-6">
        <p className="mb-3 flex justify-between gap-4 text-sm text-muted">
          <time
            dateTime={post.createdAt.toISOString()}
            title={post.createdAt.toUTCString()}
          >
            {timeAgo(post.createdAt, now)}
            {post.editedAt && !isRemoved && " (edited)"}
          </time>
          <Link
            href={`/forum/post/${id}`}
            prefetch={false}
            aria-label={`Link to post ${number}`}
            className="hover:text-accent-ink"
          >
            #{number}
          </Link>
        </p>
        {isRemoved ? (
          <p className="text-muted">A moderator removed this post.</p>
        ) : isOwn && !topic.isLocked ? (
          <OwnPost
            postId={id}
            board={topic.board}
            body={body}
            images={images.map((image) => ({
              id: image.id,
              url: `/api/images/${image.id}`,
            }))}
            deletes={!isOpening ? "post" : topic.posts === 1 ? "topic" : null}
          >
            {content}
          </OwnPost>
        ) : isBlocked ? (
          <Blocked what="post">{content}</Blocked>
        ) : (
          content
        )}
        {!isRemoved && !isOwn && (
          <div className="mt-4 flex flex-wrap items-start gap-x-5">
            {canReply && body && (
              <div className="mt-4">
                <QuoteButton postId={id} name={name} body={body} />
              </div>
            )}
            <ReportButton
              what="post"
              send={sendPostReport.bind(null, id)}
              signInHref={signInHref}
            />
            {isStaff && (
              <div className="mt-4">
                <DecisionButtons
                  decide={decideOnPost.bind(null, id)}
                  choices={[
                    {
                      decision: "remove",
                      label: isOpening ? "Remove topic" : "Remove post",
                    },
                  ]}
                />
              </div>
            )}
          </div>
        )}
      </div>
    </li>
  );
}
