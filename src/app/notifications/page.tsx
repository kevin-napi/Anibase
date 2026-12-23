import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { NoticeList } from "@/components/notice-list";
import { getCurrentUser } from "@/lib/auth";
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

  return (
    <>
      {notices.some(({ isUnread }) => isUnread) && (
        <form action={markAllRead} className="mt-4">
          <button className="underline hover:text-accent-ink">
            Mark all as read
          </button>
        </form>
      )}
      <NoticeList notices={notices} now={now} />
    </>
  );
}
