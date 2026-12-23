import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { BanNotice } from "@/components/ban-notice";
import { NewTopicForm } from "@/components/new-topic-form";
import { getCurrentUser } from "@/lib/auth";
import { getBan } from "@/lib/ban-data";
import { findBoard } from "@/lib/forum";
import { getOwnProfile } from "@/lib/profile-data";
import { isModerator } from "@/lib/report-data";

type Props = PageProps<"/forum/[board]/new">;

export const metadata: Metadata = {
  title: "Start a topic",
  robots: { index: false },
};

export default function NewTopicPage({ params }: Props) {
  return (
    <div className="mx-auto max-w-3xl px-4 pt-12 sm:px-6">
      <Suspense>
        <NewTopic params={params} />
      </Suspense>
    </div>
  );
}

async function NewTopic({ params }: Pick<Props, "params">) {
  const board = findBoard((await params).board);
  if (!board) notFound();
  const user = await getCurrentUser();
  if (!user) redirect(`/sign-in?next=/forum/${board.id}/new`);
  if (board.isAutomatic) notFound();
  if (board.isStaffOnly && !(await isModerator(user.id))) notFound();
  const [profile, ban] = await Promise.all([
    getOwnProfile(user.id),
    getBan(user.id),
  ]);

  return (
    <>
      <p>
        <Link
          href={`/forum/${board.id}`}
          className="underline hover:text-accent-ink"
        >
          {board.name}
        </Link>
      </p>
      <h1 className="mt-2 font-display text-4xl font-extrabold">
        Start a topic
      </h1>
      {ban ? (
        <div className="mt-6">
          <BanNotice ban={ban} />
        </div>
      ) : profile ? (
        <>
          <p className="mt-3 mb-8 max-w-prose text-muted">
            Be kind, cover up spoilers, and don&apos;t post anything sexual,
            hateful or illegal. Moderators remove what breaks these rules.
          </p>
          <NewTopicForm board={board.id} />
        </>
      ) : (
        <p className="mt-6">
          Posts are signed with your public profile.{" "}
          <Link
            href="/account/profile"
            className="underline hover:text-accent-ink"
          >
            Create yours to start a topic
          </Link>
        </p>
      )}
    </>
  );
}
