/** Below this many watched anime, a percentage says little about anyone. */
export const MIN_WATCHED = 5;

/** Taking a request back doesn't make room for another. */
export const REQUESTS_PER_DAY = 20;

/** How two people know each other, as the first one sees it. */
export type Friendship = "none" | "sent" | "received" | "friends" | "blocked";

export const FRIEND_ACTIONS = [
  "request",
  "accept",
  "remove",
  "block",
  "unblock",
] as const;
export type FriendAction = (typeof FRIEND_ACTIONS)[number];

/** Strict, as an array like ["request"] would pass for its text elsewhere. */
export const isFriendAction = (value: unknown): value is FriendAction =>
  typeof value === "string" &&
  (FRIEND_ACTIONS as readonly string[]).includes(value);

/** What two people have watched. */
export type Overlap = {
  yours: number;
  theirs: number;
  shared: number;
  /**
   * The shared anime again, but each counts for less the further apart the two
   * ratings are: 1 for the same rating or a missing one, 0 for 1 against 10.
   */
  agreement: number;
};

/**
 * How alike two people's anime are, from 0 to 100: how much their lists
 * overlap, weighed by how well their ratings agree. Null when either has
 * watched too little to tell.
 */
export function similarity(overlap: Overlap): number | null {
  const { yours, theirs, shared, agreement } = overlap;
  if (Math.min(yours, theirs) < MIN_WATCHED) return null;
  if (shared === 0) return 0;
  // Dividing by the geometric mean is kinder to a short list next to a long
  // one than dividing by everything either has seen.
  const percent = Math.round((100 * agreement) / Math.sqrt(yours * theirs));
  // Only identical lists are 100%.
  const isSame = shared === yours && shared === theirs && agreement === shared;
  return isSame ? 100 : Math.min(Math.max(percent, 1), 99);
}

const VERDICTS: [from: number, verdict: string][] = [
  [75, "Taste twins"],
  [55, "Kindred spirits"],
  [35, "Good match"],
  [15, "Some overlap"],
  [1, "Different worlds"],
  [0, "Nothing in common yet"],
];

export function verdict(percent: number): string {
  return VERDICTS.find(([from]) => percent >= from)![1];
}
