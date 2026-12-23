import type { Metadata } from "next";
import Link from "next/link";
import { after, connection } from "next/server";
import { Suspense } from "react";
import { BoardIcon } from "@/components/board-icon";
import { ForumSearch } from "@/components/forum-search";
import { TopicList } from "@/components/topic-list";
import { getDb } from "@/db";
import { openEpisodeTopics } from "@/lib/episode-topics";
import { BOARD_GROUPS } from "@/lib/forum";
import { countTopics, getLatestTopics } from "@/lib/forum-data";

export const metadata: Metadata = {
  title: "Forum",
  description: "Talk about anime, manga and almost anything else.",
};

const LATEST = 8;

export default function ForumPage() {
  return (
    <div className="mx-auto max-w-5xl px-4 pt-12 sm:px-6">
      <h1 className="font-display text-4xl font-extrabold">Forum</h1>
      <p className="mt-2 text-muted">
        Talk about anime, manga and almost anything else.
      </p>
      <div className="mt-6 max-w-2xl">
        <ForumSearch />
      </div>
      <Suspense
        fallback={
          <div
            role="status"
            className="mt-10 h-96 animate-pulse rounded-lg bg-panel"
          >
            <span className="sr-only">Loading the forum</span>
          </div>
        }
      >
        <Forum />
      </Suspense>
    </div>
  );
}

async function Forum() {
  await connection();
  if (!getDb()) return <p className="mt-10">The forum isn&apos;t open yet.</p>;
  after(openEpisodeTopics);
  const [counts, latest] = await Promise.all([
    countTopics(),
    getLatestTopics(LATEST),
  ]);
  return (
    <>
      {BOARD_GROUPS.map((group) => (
        <section
          key={group.name}
          className="mt-8 overflow-hidden rounded-lg bg-panel shadow-[0_3px_0_var(--color-line)]"
        >
          <h2 className="bg-sky px-4 py-2.5 font-display text-lg font-bold sm:px-5">
            {group.name}
          </h2>
          <ul className="divide-y divide-line">
            {group.boards.map(({ id, name, about }) => {
              const topics = counts.get(id) ?? 0;
              return (
                <li key={id}>
                  <Link
                    href={`/forum/${id}`}
                    className="group flex items-center gap-4 px-4 py-4 hover:bg-page/60 sm:px-5"
                  >
                    <BoardIcon board={id} />
                    <div className="min-w-0 flex-1">
                      <h3 className="font-display text-xl leading-tight font-bold group-hover:text-accent-ink">
                        {name}
                      </h3>
                      <p className="mt-1">{about}</p>
                      <p className="mt-1 text-sm text-muted">
                        {topics} {topics === 1 ? "topic" : "topics"}
                      </p>
                    </div>
                    <svg
                      aria-hidden
                      viewBox="0 0 10 16"
                      className="h-4 w-2.5 shrink-0 fill-none stroke-muted stroke-2 [stroke-linecap:round] [stroke-linejoin:round]"
                    >
                      <path d="m2 2 6 6-6 6" />
                    </svg>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
      {latest.length > 0 && (
        <section className="mt-14">
          <h2 className="mb-4 font-display text-2xl font-bold">
            Latest discussions
          </h2>
          <TopicList topics={latest} now={new Date()} showBoard />
        </section>
      )}
    </>
  );
}
