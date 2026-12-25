import type { Rarity } from "./loot.ts";

/** What admins can give away with Shasho: see "Gifts" in README.md. */
export const GIFTS = ["boxes", "card"] as const;
export type GiftKind = (typeof GIFTS)[number];

/** In one gift. The database checks this too. */
export const MAX_BOXES = 10;
export const MAX_NOTE = 200;
/** What an admin can give a day, starting at midnight UTC. */
export const DAILY_LIMITS: Record<GiftKind, number> = { boxes: 10, card: 5 };
/** How long a card can be looked at before it's given. In minutes. */
export const CARD_MINUTES = 15;

/** Why nothing was given. */
export type Refusal =
  | "not_admin"
  /** Whoever wanted to give it is. The next two are about the receiver. */
  | "giver_muted"
  | "banned"
  | "muted"
  | "no_account"
  | "self"
  | "over_limit";

/** How something in Shasho's log ended. */
export type LogResult =
  | Refusal
  | "given"
  /** A card that was looked up. It becomes "given" once it is. */
  | "asked"
  /** The log itself was opened. */
  | "viewed"
  /** /post and /episodes: done, or only tried. */
  | "used"
  | "not_allowed";

/** Who did what where, as Discord says it. */
export type Caller = {
  interactionId: string;
  discordId: string;
  guildId: string;
  channelId: string | null;
};

export type BoxesGift = { receiver: string; amount: number; note: string };
export type CardGift = {
  receiver: string;
  /** What was typed. */
  character: string;
  rarity: Rarity;
  note: string;
};

export type Refused = {
  result: Refusal;
  /** How many more they can give today. */
  left: number;
};
/** The same request came twice, and the first one counts. */
export type Repeat = { result: "repeat" };

export type LogEntry = {
  id: number;
  command: string;
  result: LogResult;
  /** Ids on Discord. */
  actor: string;
  receiver: string | null;
  channelId: string | null;
  amount: number | null;
  /** How many of the boxes were opened. Null for anything else. */
  opened: number | null;
  character: string | null;
  rarity: Rarity | null;
  note: string;
  at: Date;
};
