import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { BoardIcon } from "@/components/board-icon";
import { getCurrentUser } from "@/lib/auth";
import { postHref, timeAgo } from "@/lib/forum";
import { markAllRead } from "@/lib/notification-actions";
import { getReplies } from "@/lib/notification-data";
import { groupReplies } from "@/lib/notifications";

export const metadata: Metadata = { title: "Notifications" };

/** How many of the latest replies to look at. */
const LATEST = 100;

export default function NotificationsPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 pt-12 sm:px-6">
      <h1 className="font-display text-4xl font-extrabold">Notifications</h1>
      <Suspense>
        <Notifications />
      </Suspense>
    </div>
  );
}

async function Notifications() {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in?next=/notifications");
  const notices = groupReplies(await getReplies(user.id, LATEST));
  const now = new Date();

  if (notices.length === 0) {
    return (
      <p className="mt-6">
        Nothing yet. You&apos;ll hear here when someone replies to your topic or
        quotes you in the{" "}
        <Link href="/forum" className="underline hover:text-accent-ink">
          forum
        </Link>
        .
      </p>
    );
  }
  return (
    <>
      {notices.some(({ isUnread }) => isUnread) && (
        <form action={markAllRead} className="mt-4">
          <button className="underline hover:text-accent-ink">
            Mark all as read
          </button>
        </form>
      )}
      <ul className="mt-6 divide-y divide-line overflow-hidden rounded-lg bg-panel shadow-[0_3px_0_var(--color-line)]">
        {notices.map(({ topicId, title, board, text, first, at, isUnread }) => (
          <li key={`${first.postId} ${isUnread}`}>
            <Link
              href={postHref(topicId, first.postId, first.before)}
              className="flex items-center gap-4 px-4 py-4 hover:bg-page/60 sm:px-5"
            >
              <BoardIcon board={board} />
              <div className="min-w-0 flex-1 wrap-anywhere">
                <p>
                  {text} <span className="font-semibold">{title}</span>
                </p>
                <p className="mt-0.5 text-sm text-muted">{timeAgo(at, now)}</p>
              </div>
              {isUnread && (
                <span className="shrink-0 rounded-sm bg-sun px-1.5 text-sm font-semibold text-ink">
                  New
                </span>
              )}
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
