import { cleanText } from "./text.ts";

/** How long bans last, in days; null is for good. */
export const BAN_LENGTHS = {
  day: { label: "1 day", days: 1 },
  week: { label: "1 week", days: 7 },
  month: { label: "30 days", days: 30 },
  forever: { label: "For good", days: null },
} as const;
export type BanLength = keyof typeof BAN_LENGTHS;

export const MAX_BAN_REASON = 200;

export type Ban = {
  /** Shown to the person who's banned. */
  reason: string;
  /** Null for good. */
  until: Date | null;
};

export function parseBan(
  length: unknown,
  reason: unknown,
  now: Date,
): Ban | { error: string } {
  if (typeof length !== "string" || !Object.hasOwn(BAN_LENGTHS, length)) {
    return { error: "Choose how long the ban lasts." };
  }
  const text = typeof reason === "string" ? cleanText(reason) : "";
  if (!text) return { error: "Say why. They'll see this." };
  if ([...text].length > MAX_BAN_REASON) {
    return { error: `Keep the reason to ${MAX_BAN_REASON} characters.` };
  }
  const { days } = BAN_LENGTHS[length as BanLength];
  const until = days && new Date(now.getTime() + days * 24 * 60 * 60 * 1000);
  return { reason: text, until };
}

// In UTC, so it says the same wherever it's shown.
const time = new Intl.DateTimeFormat("en-US", {
  dateStyle: "long",
  timeStyle: "short",
  timeZone: "UTC",
});

export const banLength = ({ until }: Ban) =>
  until ? `until ${time.format(until)} UTC` : "for good";

/** Tells someone they're banned. */
export const banMessage = (ban: Ban) =>
  `You're banned from posting ${banLength(ban)}. The reason: ${ban.reason}`;
