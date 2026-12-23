import Link from "next/link";
import { postHref, timeAgo } from "@/lib/forum";
import { conversationHref } from "@/lib/messages";
import type { Notice } from "@/lib/notifications";
import { BoardIcon } from "./board-icon";
import { CutImage } from "./ticket";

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
        Nothing yet. You&apos;ll hear here about friend requests, messages from
        friends, anime you plan to watch that are about to start, and new topics
        and replies in the{" "}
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
      {notices.map((notice) => {
        const { key, href, icon, before, after } = lineOf(notice);
        return (
          <li key={key}>
            <Link
              href={href}
              className={`flex items-center ${isSmall ? "gap-3 rounded-lg p-2 text-sm hover:bg-page" : "gap-4 px-4 py-4 hover:bg-page/60 sm:px-5"}`}
            >
              {notice.kind === "upcoming" && notice.cover?.extraLarge ? (
                <CutImage
                  src={notice.cover.extraLarge}
                  color={notice.cover.color}
                  sizes={isSmall ? "32px" : "52px"}
                  className={
                    isSmall ? "h-11 w-8 rounded-l-sm" : "h-17 w-13 rounded-l-md"
                  }
                />
              ) : (
                <BoardIcon board={icon} isSmall={isSmall} />
              )}
              <div className="min-w-0 flex-1 wrap-anywhere">
                <p className={isSmall ? "line-clamp-2" : undefined}>
                  {before}
                  <span className="font-semibold">{notice.title}</span>
                  {after}
                </p>
                <p className="mt-0.5 text-sm text-muted">
                  {timeAgo(notice.at, now)}
                </p>
              </div>
              {notice.isUnread && (
                <span className="shrink-0 rounded-sm bg-sun px-1.5 text-sm font-semibold text-ink">
                  New
                </span>
              )}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

/** Where a notice leads, and what goes around its title. */
function lineOf(notice: Notice) {
  if (notice.kind === "reply") {
    const { topicId, first, board, isUnread, text } = notice;
    return {
      key: `reply ${first.postId} ${isUnread}`,
      href: postHref(topicId, first.postId, first.before),
      icon: board,
      before: `${text} `,
      after: "",
    };
  }
  if (notice.kind === "friend") {
    return {
      key: `friend ${notice.userId}`,
      href: "/friends",
      icon: "users",
      before: "",
      after: ` ${notice.text}`,
    };
  }
  if (notice.kind === "message") {
    return {
      key: `message ${notice.userId}`,
      href: conversationHref(notice.userId),
      icon: "messages",
      before: "",
      after: " wrote to you",
    };
  }
  const { mediaId, isUnread, text } = notice;
  return {
    key: `anime ${mediaId} ${isUnread}`,
    href: `/anime/${mediaId}`,
    icon: "episodes",
    before: "",
    after: ` ${text}`,
  };
}
