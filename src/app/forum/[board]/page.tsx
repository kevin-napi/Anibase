import { setTimeout } from "node:timers/promises";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { after, connection } from "next/server";
import { Suspense } from "react";
import { ForumSearch } from "@/components/forum-search";
import { PageLinks } from "@/components/page-links";
import { TopicList } from "@/components/topic-list";
import { getDb } from "@/db";
import { getCurrentUser } from "@/lib/auth";
import { findBoard, lastPageOf, pageFrom, TOPICS_PER_PAGE } from "@/lib/forum";
import { openEpisodeTopics } from "@/lib/episode-topics";
import { countTopics, getTopics } from "@/lib/forum-data";
import { isModerator } from "@/lib/report-data";

/** How long new episodes may keep the board waiting. */
const MAX_WAIT = 2000;

type Props = PageProps<"/forum/[board]">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const board = findBoard((await params).board);
  return { title: board?.name ?? "Forum", description: board?.about };
}

export default function BoardPage(props: Props) {
  return (
    <div className="mx-auto max-w-5xl px-4 pt-12 sm:px-6">
      <Suspense>
        <Board {...props} />
      </Suspense>
    </div>
  );
}

async function Board({ params, searchParams }: Props) {
  const board = findBoard((await params).board);
  if (!board) notFound();
  await connection();
  if (!getDb()) notFound();
  if (board.isAutomatic) {
    // A slow AniList can go on after the page, which has older topics to show.
    after(openEpisodeTopics);
    await Promise.race([openEpisodeTopics(), setTimeout(MAX_WAIT)]);
  }

  const [counts, user] = await Promise.all([countTopics(), getCurrentUser()]);
  const lastPage = lastPageOf(counts.get(board.id) ?? 0, TOPICS_PER_PAGE);
  const page = pageFrom((await searchParams).page, lastPage);
  const [topics, canStart] = await Promise.all([
    getTopics(board.id, page),
    !board.isAutomatic &&
      (!board.isStaffOnly || (user !== null && isModerator(user.id))),
  ]);

  return (
    <>
      <p>
        <Link href="/forum" className="underline hover:text-accent-ink">
          Forum
        </Link>
      </p>
      <div className="mt-2 mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-4xl font-extrabold">{board.name}</h1>
          <p className="mt-2 text-muted">{board.about}</p>
        </div>
        {canStart && (
          <Link
            href={`/forum/${board.id}/new`}
            className="rounded-md bg-accent px-5 py-2.5 font-semibold text-ink hover:bg-fg hover:text-page"
          >
            Start a topic
          </Link>
        )}
      </div>
      <div className="mb-6 max-w-2xl">
        <ForumSearch board={board.id} />
      </div>
      {topics.length === 0 ? (
        <p>No topics here yet.{canStart && " Yours could be the first."}</p>
      ) : (
        <TopicList topics={topics} now={new Date()} />
      )}
      <div className="mt-8">
        <PageLinks
          page={page}
          lastPage={lastPage}
          href={(number) => `/forum/${board.id}?page=${number}`}
        />
      </div>
    </>
  );
}
