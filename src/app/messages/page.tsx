import type { Metadata } from "next";
import Link from "next/link";
import { redirect, unstable_rethrow } from "next/navigation";
import { Suspense } from "react";
import { Avatar } from "@/components/avatar";
import { PageLinks } from "@/components/page-links";
import { RefreshOnReturn } from "@/components/refresh-on-return";
import { getCurrentUser } from "@/lib/auth";
import { lastPageOf, NO_PROFILE, pageFrom, timeAgo } from "@/lib/forum";
import {
  countConversations,
  getConversations,
  type ConversationSummary,
} from "@/lib/message-data";
import { CONVERSATIONS_PER_PAGE, conversationHref } from "@/lib/messages";
import { pictureUrls } from "@/lib/profile-data";

export const metadata: Metadata = {
  title: "Messages",
  robots: { index: false },
};

export default function MessagesPage({ searchParams }: PageProps<"/messages">) {
  return (
    <div className="mx-auto max-w-3xl px-4 pt-12 sm:px-6">
      <h1 className="font-display text-4xl font-extrabold">Messages</h1>
      <Suspense>
        <Conversations searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Conversations({
  searchParams,
}: Pick<PageProps<"/messages">, "searchParams">) {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in?next=/messages");
  const total = await countConversations(user.id);
  if (total === 0) {
    return (
      <p className="mt-6">
        No messages yet. To write to a friend, go to their profile from{" "}
        <Link href="/friends" className="underline hover:text-accent-ink">
          your friends
        </Link>
        .
      </p>
    );
  }
  const lastPage = lastPageOf(total, CONVERSATIONS_PER_PAGE);
  const page = pageFrom((await searchParams).page, lastPage);
  const conversations = await getConversations(user.id, page);
  const people = conversations.flatMap(({ userId, author }) =>
    author ? { userId, ...author } : [],
  );
  const urls = await pictureUrls(people).catch((error) => {
    unstable_rethrow(error); // Next.js signals prerendering with errors.
    console.error("Could not load people's pictures", error);
    return [];
  });
  const pictures = new Map(people.map(({ userId }, i) => [userId, urls[i]]));
  const now = new Date();

  return (
    <>
      <RefreshOnReturn />
      <ul className="mt-6 mb-6 divide-y divide-line overflow-hidden rounded-lg bg-panel shadow-[0_3px_0_var(--color-line)]">
        {conversations.map((item) => (
          <li key={item.userId}>
            <Row
              conversation={item}
              picture={pictures.get(item.userId) ?? null}
              now={now}
            />
          </li>
        ))}
      </ul>
      <PageLinks
        page={page}
        lastPage={lastPage}
        href={(number) => `/messages?page=${number}`}
      />
    </>
  );
}

function Row({
  conversation: { userId, author, last, unread, isBlocked },
  picture,
  now,
}: {
  conversation: ConversationSummary;
  picture: string | null;
  now: Date;
}) {
  const name = author?.name ?? NO_PROFILE;
  return (
    <Link
      href={conversationHref(userId)}
      className="flex items-center gap-4 px-4 py-4 hover:bg-page/60 focus-visible:-outline-offset-2! sm:px-5"
    >
      <span className="shrink-0">
        <Avatar name={name} image={picture} size={48} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline justify-between gap-3">
          <span className="truncate font-semibold">{name}</span>
          <span className="shrink-0 text-sm text-muted">
            {timeAgo(last.at, now)}
          </span>
        </span>
        <span className="mt-0.5 flex items-center justify-between gap-3">
          <span
            className={`truncate ${unread > 0 ? "font-semibold" : "text-muted"}`}
          >
            {isBlocked ? "You blocked this person." : preview(last)}
          </span>
          {unread > 0 && (
            <span className="shrink-0 rounded-sm bg-sun px-1.5 text-sm font-semibold text-ink">
              {unread} new
            </span>
          )}
        </span>
      </span>
    </Link>
  );
}

function preview({ isOwn, body }: ConversationSummary["last"]) {
  if (body === null) return "A moderator removed this message.";
  return `${isOwn ? "You: " : ""}${body}`;
}
