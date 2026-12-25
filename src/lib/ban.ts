import { cleanText } from "./text.ts";

/** How long bans last, in hours; null is for good. */
export const BAN_LENGTHS = {
  day: { label: "1 day", hours: 24 },
  week: { label: "1 week", hours: 7 * 24 },
  month: { label: "30 days", hours: 30 * 24 },
  forever: { label: "For good", hours: null },
} as const;
/** Mutes are for staff, and never for good. */
export const MUTE_LENGTHS = {
  hour: { label: "1 hour", hours: 1 },
  day: { label: "1 day", hours: 24 },
  week: { label: "1 week", hours: 7 * 24 },
} as const;
export type BanLength = keyof typeof BAN_LENGTHS | keyof typeof MUTE_LENGTHS;

export const MAX_BAN_REASON = 200;

export type Ban = {
  /** Shown to the person who's banned. */
  reason: string;
  /** Null for good. */
  until: Date | null;
};

/** One that's in force. A mute does the same as a ban, under another name. */
export type CurrentBan = Ban & { isMute: boolean };

export const parseBan = (length: unknown, reason: unknown, now: Date) =>
  parse(BAN_LENGTHS, "Choose how long the ban lasts.", length, reason, now);
export const parseMute = (length: unknown, reason: unknown, now: Date) =>
  parse(MUTE_LENGTHS, "Choose how long the mute lasts.", length, reason, now);

function parse(
  lengths: Record<string, { hours: number | null }>,
  noLength: string,
  length: unknown,
  reason: unknown,
  now: Date,
): Ban | { error: string } {
  if (typeof length !== "string" || !Object.hasOwn(lengths, length)) {
    return { error: noLength };
  }
  const text = typeof reason === "string" ? cleanText(reason) : "";
  if (!text) return { error: "Say why. They'll see this." };
  if ([...text].length > MAX_BAN_REASON) {
    return { error: `Keep the reason to ${MAX_BAN_REASON} characters.` };
  }
  const { hours } = lengths[length];
  const until =
    hours === null ? null : new Date(now.getTime() + hours * 60 * 60 * 1000);
  return { reason: text, until };
}

// In UTC, so it says the same wherever it's shown.
const time = new Intl.DateTimeFormat("en-US", {
  dateStyle: "long",
  timeStyle: "short",
  timeZone: "UTC",
});

export const banLength = ({ until }: Pick<Ban, "until">) =>
  until ? `until ${time.format(until)} UTC` : "for good";

export const banName = ({ isMute }: Pick<CurrentBan, "isMute">) =>
  isMute ? "Muted" : "Banned";

/** Tells someone they're banned or muted. */
export const banMessage = (ban: CurrentBan) =>
  `You're ${ban.isMute ? "muted" : "banned from posting"} ${banLength(ban)}. The reason: ${ban.reason}`;
