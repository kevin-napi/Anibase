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

/** What the notifications page shows as one line. */
export type Notice = Pick<
  Reply,
  "topicId" | "title" | "board" | "isQuote" | "isUnread"
> & {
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
export function groupReplies(replies: Reply[]): Notice[] {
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
