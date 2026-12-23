import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { ForumSearch } from "@/components/forum-search";
import { PageLinks } from "@/components/page-links";
import { getDb } from "@/db";
import { getCurrentUser } from "@/lib/auth";
import {
  excerpt,
  findBoard,
  lastPageOf,
  postHref,
  searchWords,
  splitAtWords,
  timeAgo,
  TOPICS_PER_PAGE,
} from "@/lib/forum";
import { searchTopics } from "@/lib/forum-data";
import { plainText } from "@/lib/post-text";

type Props = PageProps<"/forum/search">;

export const metadata: Metadata = {
  title: "Search the forum",
  robots: { index: false },
};

/** Nobody looks further, and it keeps made-up page numbers cheap. */
const MAX_PAGE = 50;

export default function ForumSearchPage({ searchParams }: Props) {
  return (
    <div className="mx-auto max-w-5xl px-4 pt-12 sm:px-6">
      <p>
        <Link href="/forum" className="underline hover:text-accent-ink">
          Forum
        </Link>
      </p>
      <h1 className="mt-2 mb-6 font-display text-4xl font-extrabold">
        Search the forum
      </h1>
      <Suspense>
        <Results searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Results({ searchParams }: Pick<Props, "searchParams">) {
  const params = await searchParams;
  await connection();
  const query = typeof params.q === "string" ? params.q : "";
  const words = searchWords(query);
  const board = findBoard(params.board) ?? null;
  const page = Math.min(
    Math.max(Math.trunc(Number(params.page)) || 1, 1),
    MAX_PAGE,
  );
  const form = <ForumSearch query={query} board={board?.id} />;
  if (words.length === 0 || !getDb()) return form;
  // One letter would find nearly everything; one Japanese character wouldn't.
  if (words.every((word) => /^[\x00-\x7f]$/.test(word))) {
    return (
      <>
        {form}
        <p className="mt-8">Type at least two letters.</p>
      </>
    );
  }

  const user = await getCurrentUser();
  const found = await searchTopics(
    { words, board: board?.id ?? null },
    page,
    user?.id ?? null,
  );
  if (!found) {
    return (
      <>
        {form}
        <p role="status" className="mt-8">
          That search took too long. Try again with longer or fewer words, or in
          one board.
        </p>
      </>
    );
  }
  const { topics, total } = found;
  const now = new Date();
  const href = (number: number) =>
    `/forum/search?${new URLSearchParams({
      q: query,
      ...(board && { board: board.id }),
      ...(number > 1 && { page: String(number) }),
    })}`;

  return (
    <>
      {form}
      <p role="status" className="mt-8 mb-4 text-muted">
        {topics.length === 0
          ? `Nothing found${board ? ` in ${board.name}` : ""}. Try fewer or other words.`
          : `${total} ${total === 1 ? "topic" : "topics"}`}
      </p>
      {topics.length > 0 && (
        <ul className="divide-y divide-line overflow-hidden rounded-lg bg-panel shadow-[0_3px_0_var(--color-line)]">
          {topics.map(({ id, title, author, match, ...topic }) => (
            <li
              key={id}
              className="relative px-4 py-4 hover:bg-page/60 sm:px-5"
            >
              <h2 className="font-semibold wrap-anywhere">
                <Link
                  href={
                    match
                      ? postHref(id, match.postId, match.before)
                      : `/forum/topic/${id}`
                  }
                  prefetch={false}
                  className="after:absolute after:inset-0 hover:text-accent-ink"
                >
                  <Highlighted text={title} words={words} />
                </Link>
              </h2>
              {match && (
                <p className="mt-1 wrap-anywhere">
                  <Highlighted
                    text={excerpt(plainText(match.body), words)}
                    words={words}
                  />
                </p>
              )}
              <p className="mt-1 text-sm text-muted">
                {findBoard(topic.board)?.name}
                {!topic.episode &&
                  `, by ${author?.name ?? "someone without a profile"}`}
                . {topic.replies} {topic.replies === 1 ? "reply" : "replies"},{" "}
                {topic.episode && topic.replies === 0 ? "aired" : "latest"}{" "}
                {timeAgo(
                  topic.episode && topic.replies === 0
                    ? topic.createdAt
                    : topic.lastPostAt,
                  now,
                )}
              </p>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-8">
        <PageLinks
          page={page}
          lastPage={Math.min(lastPageOf(total, TOPICS_PER_PAGE), MAX_PAGE)}
          href={href}
        />
      </div>
    </>
  );
}

function Highlighted({ text, words }: { text: string; words: string[] }) {
  return splitAtWords(text, words).map((piece, index) =>
    index % 2 === 1 ? (
      <mark key={index} className="rounded-sm bg-sun px-0.5 text-ink">
        {piece}
      </mark>
    ) : (
      piece
    ),
  );
}
