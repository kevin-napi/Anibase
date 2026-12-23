import { timeUntil } from "./format.ts";
import type { Cover } from "./types";

/** "episode" when one is out, "upcoming" when the first is about to be. */
export const AIRING_NEWS = ["episode", "upcoming"] as const;
export type AiringNews = (typeof AIRING_NEWS)[number];

/** The switches in the account settings. All are on until someone changes one. */
export const SWITCHES = [
  {
    name: "episodes",
    label: "New episodes",
    about: "When an anime you're watching gets a new episode.",
  },
  {
    name: "upcoming",
    label: "Upcoming anime",
    about: "The day before an anime you plan to watch starts.",
  },
  {
    name: "replies",
    label: "Forum replies",
    about: "When someone replies to your topic or quotes you.",
  },
] as const;
export type SwitchName = (typeof SWITCHES)[number]["name"];
export type Switches = Record<SwitchName, boolean>;

/** Checks what a browser sent, which may be anything. */
export const isSwitchName = (value: unknown): value is SwitchName =>
  SWITCHES.some(({ name }) => name === value);

/** One reply someone was told about. */
export type Reply = {
  postId: number;
  /** How many posts come before it in its topic. */
  before: number;
  topicId: number;
  title: string;
  board: string;
  authorId: string;
  /** Null without a public profile. */
  authorName: string | null;
  isQuote: boolean;
  isUnread: boolean;
  createdAt: Date;
};

/** What the notifications page shows as one line about replies. */
export type ReplyNotice = Pick<
  Reply,
  "topicId" | "title" | "board" | "isQuote" | "isUnread"
> & {
  kind: "reply";
  /** Who did what, to go before the topic's title. */
  text: string;
  /** The oldest reply in it, which is where to start reading. */
  first: Pick<Reply, "postId" | "before">;
  /** When the newest came in. */
  at: Date;
};

/**
 * Puts replies to the same topic in one line, so a busy topic doesn't bury the
 * rest. Quotes keep a line each. Expects and keeps the order of getReplies.
 */
export function groupReplies(replies: Reply[]): ReplyNotice[] {
  const groups = Map.groupBy(
    replies,
    ({ topicId, postId, isQuote, isUnread }) =>
      isQuote ? `quote ${postId}` : `topic ${topicId} ${isUnread}`,
  );
  return [...groups.values()].map((group) => {
    const newest = group[0];
    const { topicId, title, board, isQuote, isUnread, createdAt } = newest;
    const { postId, before } = group[group.length - 1];
    const others = new Set(group.map(({ authorId }) => authorId)).size - 1;
    const who =
      (newest.authorName ?? "Someone") +
      (others > 0 ? ` and ${others} other${others > 1 ? "s" : ""}` : "");
    return {
      kind: "reply",
      topicId,
      title,
      board,
      isQuote,
      isUnread,
      text: `${who} ${isQuote ? "quoted you in" : "replied to"}`,
      first: { postId, before },
      at: createdAt,
    };
  });
}

/** One episode someone was told about. */
export type AiringItem = {
  mediaId: number;
  episode: number;
  news: AiringNews;
  title: string;
  airsAt: Date;
  createdAt: Date;
  isUnread: boolean;
};

/** A line about an anime. Its title goes between the two texts. */
export type AiringNotice = Pick<
  AiringItem,
  "mediaId" | "title" | "isUnread"
> & {
  kind: AiringNews;
  /** Only while it's in the timetable. */
  cover?: Cover;
  before: string;
  after: string;
  at: Date;
};

export type Notice = ReplyNotice | AiringNotice;

/**
 * Puts new episodes of the same anime in one line, as some come out all at
 * once. Keeps the order.
 */
export function groupAirings(items: AiringItem[], now: Date): AiringNotice[] {
  const groups = Map.groupBy(
    items,
    ({ mediaId, news, isUnread }) => `${mediaId} ${news} ${isUnread}`,
  );
  return [...groups.values()].map((group) => {
    const { mediaId, title, isUnread, news, airsAt, createdAt } = group[0];
    const shared = { kind: news, mediaId, title, isUnread };
    if (news === "upcoming") {
      const left = timeUntil(airsAt.getTime() / 1000, now.getTime());
      const after = left ? ` starts in ${left}` : " has started";
      return { ...shared, before: "", after, at: createdAt };
    }
    const episodes = group.map(({ episode }) => episode).sort((a, b) => a - b);
    const isMany = episodes.length > 1;
    const before = isMany
      ? `Episodes ${joinNumbers(episodes)} of `
      : `Episode ${episodes[0]} of `;
    return {
      ...shared,
      before,
      after: isMany ? " are out" : " is out",
      at: airsAt,
    };
  });
}

/** "3 and 4", "3 to 6", or "3, 5 and 9". Expects them sorted. */
function joinNumbers(numbers: number[]): string {
  const first = numbers[0];
  const last = numbers[numbers.length - 1];
  if (numbers.length > 2 && last - first === numbers.length - 1) {
    return `${first} to ${last}`;
  }
  return `${numbers.slice(0, -1).join(", ")} and ${last}`;
}

/** All notices together: unread ones first, then newest first. */
export const sortNotices = (...lists: Notice[][]): Notice[] =>
  lists
    .flat()
    .sort(
      (a, b) =>
        Number(b.isUnread) - Number(a.isUnread) ||
        b.at.getTime() - a.at.getTime(),
    );
