import { timeUntil } from "./format.ts";
import type { Cover } from "./types";

/** The switches in the account settings. All are on until someone changes one. */
export const SWITCHES = [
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
  {
    name: "topics",
    label: "New forum topics",
    about: "When someone starts a topic.",
  },
  {
    name: "friends",
    label: "Friend requests",
    about: "When someone wants to be friends or accepts your request.",
  },
  {
    name: "messages",
    label: "New messages",
    about: "When a friend writes to you.",
  },
] as const;
export type SwitchName = (typeof SWITCHES)[number]["name"];
export type Switches = Record<SwitchName, boolean>;

/** Checks what a browser sent, which may be anything. */
export const isSwitchName = (value: unknown): value is SwitchName =>
  SWITCHES.some(({ name }) => name === value);

/** One reply or new topic someone was told about. */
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
  /** It started the topic, so it's not a reply. */
  isOpening: boolean;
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
 * rest. Quotes and new topics keep a line each. Expects and keeps the order of
 * getReplies.
 */
export function groupReplies(replies: Reply[]): ReplyNotice[] {
  const groups = Map.groupBy(
    replies,
    ({ topicId, postId, isQuote, isOpening, isUnread }) =>
      isQuote || isOpening ? `post ${postId}` : `topic ${topicId} ${isUnread}`,
  );
  return [...groups.values()].map((group) => {
    const newest = group[0];
    const { topicId, title, board, isQuote, isOpening, isUnread, createdAt } =
      newest;
    const { postId, before } = group[group.length - 1];
    const others = new Set(group.map(({ authorId }) => authorId)).size - 1;
    const who =
      (newest.authorName ?? "Someone") +
      (others > 0 ? ` and ${others} other${others > 1 ? "s" : ""}` : "");
    const did = isOpening
      ? "started"
      : isQuote
        ? "quoted you in"
        : "replied to";
    return {
      kind: "reply",
      topicId,
      title,
      board,
      isQuote,
      isUnread,
      text: `${who} ${did}`,
      first: { postId, before },
      at: createdAt,
    };
  });
}

/** A planned anime that someone was told about. */
export type AiringItem = {
  mediaId: number;
  title: string;
  airsAt: Date;
  createdAt: Date;
  isUnread: boolean;
};

/** A line about an anime. */
export type AiringNotice = Pick<
  AiringItem,
  "mediaId" | "title" | "isUnread"
> & {
  kind: "upcoming";
  /** Only while it's in the timetable. */
  cover?: Cover;
  /** Goes after the title. */
  text: string;
  at: Date;
};

/** Someone who asked this person to be friends, or accepted their request. */
export type FriendItem = {
  userId: string;
  name: string;
  isAccepted: boolean;
  isUnread: boolean;
  at: Date;
};

export type FriendNotice = Pick<FriendItem, "userId" | "isUnread" | "at"> & {
  kind: "friend";
  /** Their name. */
  title: string;
  /** Goes after the name. */
  text: string;
};

export function friendNotice(item: FriendItem): FriendNotice {
  const { userId, name, isAccepted, isUnread, at } = item;
  const text = isAccepted
    ? "accepted your friend request"
    : "wants to be friends";
  return { kind: "friend", userId, title: name, text, isUnread, at };
}

/** A conversation with something new in it. One line each. */
export type MessageNotice = {
  kind: "message";
  /** Who wrote; also the conversation's address. */
  userId: string;
  /** Their name. */
  title: string;
  isUnread: boolean;
  at: Date;
};

export type Notice = ReplyNotice | AiringNotice | FriendNotice | MessageNotice;

export function airingNotice(item: AiringItem, now: Date): AiringNotice {
  const { mediaId, title, isUnread, airsAt, createdAt } = item;
  const left = timeUntil(airsAt.getTime() / 1000, now.getTime());
  const text = left ? `starts in ${left}` : "has started";
  return { kind: "upcoming", mediaId, title, isUnread, text, at: createdAt };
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
