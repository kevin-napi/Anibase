import Link from "next/link";
import { postHref, timeAgo } from "@/lib/forum";
import type { Notice } from "@/lib/notifications";
import { BoardIcon } from "./board-icon";

type Props = {
  notices: Notice[];
  now: Date;
  /** For the window under the bell. */
  isSmall?: boolean;
};

export function NoticeList({ notices, now, isSmall = false }: Props) {
  if (notices.length === 0) {
    return (
      <p className={isSmall ? "px-2 py-3" : "mt-6"}>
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
    <ul
      className={
        isSmall
          ? "space-y-1"
          : "mt-6 divide-y divide-line overflow-hidden rounded-lg bg-panel shadow-[0_3px_0_var(--color-line)]"
      }
    >
      {notices.map(({ topicId, title, board, text, first, at, isUnread }) => (
        <li key={`${first.postId} ${isUnread}`}>
          <Link
            href={postHref(topicId, first.postId, first.before)}
            className={`flex items-center ${isSmall ? "gap-3 rounded-lg p-2 text-sm hover:bg-page" : "gap-4 px-4 py-4 hover:bg-page/60 sm:px-5"}`}
          >
            <BoardIcon board={board} isSmall={isSmall} />
            <div className="min-w-0 flex-1 wrap-anywhere">
              <p className={isSmall ? "line-clamp-2" : undefined}>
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
  );
}
