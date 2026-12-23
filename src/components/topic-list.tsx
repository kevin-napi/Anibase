import Link from "next/link";
import { EpisodeCover, loadCovers } from "@/components/episode-cover";
import { findBoard, timeAgo } from "@/lib/forum";
import type { TopicSummary } from "@/lib/forum-data";

type Props = { topics: TopicSummary[]; now: Date; showBoard?: boolean };

/** Topics as rows, with how many replies each has. */
export function TopicList({ topics, now, showBoard }: Props) {
  const covers = loadCovers(
    topics.flatMap(({ episode }) => episode?.mediaId ?? []),
  );
  return (
    <ul className="divide-y divide-line overflow-hidden rounded-lg bg-panel shadow-[0_3px_0_var(--color-line)]">
      {topics.map((topic) => {
        const { id, title, author, replies } = topic;
        const marks = [
          topic.isPinned && !showBoard && "Pinned",
          topic.isLocked && "Closed",
        ].filter(Boolean);
        return (
          <li
            key={id}
            className="relative flex items-center gap-4 px-4 py-3.5 hover:bg-page/60 sm:px-5"
          >
            {topic.episode && (
              <EpisodeCover
                mediaId={topic.episode.mediaId}
                covers={covers}
                sizes="48px"
                className="h-16 w-12"
              />
            )}
            <div className="min-w-0 flex-1">
              <h3 className="font-semibold wrap-anywhere">
                {marks.map((mark) => (
                  <span
                    key={String(mark)}
                    className="mr-2 inline-block rounded-sm bg-sun px-1.5 text-sm text-ink"
                  >
                    {mark}
                  </span>
                ))}
                <Link
                  href={`/forum/topic/${id}`}
                  className="after:absolute after:inset-0 hover:text-accent-ink"
                >
                  {topic.hasPoll && "Poll: "}
                  {title}
                </Link>
              </h3>
              <p className="mt-0.5 text-sm text-muted">
                {topic.episode ? (
                  <>
                    {showBoard && `${findBoard(topic.board)?.name}. `}
                    {replies === 0 ? "Aired" : "Last reply"}{" "}
                  </>
                ) : (
                  <>
                    {showBoard && `${findBoard(topic.board)?.name}, by `}
                    {!showBoard && "By "}
                    {author?.name ?? "someone without a profile"}.{" "}
                    {replies === 0 ? "Posted" : "Last reply"}{" "}
                  </>
                )}
                {timeAgo(
                  topic.episode && replies === 0
                    ? topic.createdAt
                    : topic.lastPostAt,
                  now,
                )}
              </p>
            </div>
            <p className="shrink-0 text-center text-sm text-muted">
              <span className="block font-display text-xl leading-none font-extrabold text-fg">
                {replies}
              </span>
              {replies === 1 ? "reply" : "replies"}
            </p>
          </li>
        );
      })}
    </ul>
  );
}
