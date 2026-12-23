import Link from "next/link";
import { Suspense } from "react";
import { getSchedule } from "@/lib/anilist";
import { scheduleRange } from "@/lib/calendar";
import { recentRange } from "@/lib/episodes";
import { postHref, timeAgo } from "@/lib/forum";
import type { Notice } from "@/lib/notifications";
import type { Cover } from "@/lib/types";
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
        Nothing yet. You&apos;ll hear here about new episodes of anime
        you&apos;re watching, anime you plan to watch that are about to start,
        and replies in the{" "}
        <Link href="/forum" className="underline hover:text-accent-ink">
          forum
        </Link>
        .
      </p>
    );
  }
  const covers = notices.some(({ kind }) => kind !== "reply")
    ? loadCovers(now)
    : null;
  return (
    <ul
      className={
        isSmall
          ? "space-y-1"
          : "mt-6 divide-y divide-line overflow-hidden rounded-lg bg-panel shadow-[0_3px_0_var(--color-line)]"
      }
    >
      {notices.map((notice) => {
        const { key, href, before, after } = lineOf(notice);
        return (
          <li key={key}>
            <Link
              href={href}
              className={`flex items-center ${isSmall ? "gap-3 rounded-lg p-2 text-sm hover:bg-page" : "gap-4 px-4 py-4 hover:bg-page/60 sm:px-5"}`}
            >
              {notice.kind === "reply" || !covers ? (
                <BoardIcon
                  board={notice.kind === "reply" ? notice.board : "episodes"}
                  isSmall={isSmall}
                />
              ) : (
                <Suspense
                  fallback={<BoardIcon board="episodes" isSmall={isSmall} />}
                >
                  <AnimeCover
                    mediaId={notice.mediaId}
                    covers={covers}
                    isSmall={isSmall}
                  />
                </Suspense>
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
    const { topicId, first, isUnread, text } = notice;
    return {
      key: `reply ${first.postId} ${isUnread}`,
      href: postHref(topicId, first.postId, first.before),
      before: `${text} `,
      after: "",
    };
  }
  const { kind, mediaId, isUnread, before, after } = notice;
  return {
    key: `${kind} ${mediaId} ${isUnread}`,
    href: `/anime/${mediaId}`,
    before,
    after,
  };
}

type Covers = Promise<Map<number, Cover>>;

/**
 * Covers from the timetables that the calendar and the forum load anyway, so
 * that the bell never asks AniList about one person's anime.
 */
async function loadCovers(now: Date): Covers {
  const ranges = [recentRange(now), scheduleRange(now)];
  const schedules = await Promise.all(
    ranges.map(({ from, to }) =>
      getSchedule(from, to).catch((error) => {
        console.error("Could not load covers for notifications", error);
        return [];
      }),
    ),
  );
  return new Map(
    schedules.flat().map(({ id, coverImage }) => [id, coverImage]),
  );
}

type AnimeCoverProps = { mediaId: number; covers: Covers; isSmall: boolean };

async function AnimeCover({ mediaId, covers, isSmall }: AnimeCoverProps) {
  const cover = (await covers).get(mediaId);
  // It may have left the timetable by now.
  if (!cover?.extraLarge) {
    return <BoardIcon board="episodes" isSmall={isSmall} />;
  }
  return (
    <CutImage
      src={cover.extraLarge}
      color={cover.color}
      sizes={isSmall ? "32px" : "52px"}
      className={isSmall ? "h-11 w-8 rounded-l-sm" : "h-17 w-13 rounded-l-md"}
    />
  );
}
