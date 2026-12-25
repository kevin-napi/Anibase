/** What Shasho says about gifts, which only our own server has. */

import { displayTitle } from "./format.ts";
import {
  DAILY_LIMITS,
  MAX_BOXES,
  MAX_NOTE,
  type CardGift,
  type GiftKind,
  type LogEntry,
  type LogResult,
  type Refusal,
} from "./gifts.ts";
import { nextBoxAt, RARITIES, RARITY_INFO, type Candidate } from "./loot.ts";
import { MAX_QUERY } from "./search.ts";
import {
  button,
  escapeMarkdown,
  link,
  MANAGE_SERVER,
  message,
  onlyYou,
  row,
  SKY,
  SUN,
  text,
  type Message,
} from "./shasho.ts";

const person = (description: string, required: boolean) => ({
  type: 6,
  name: "person",
  description,
  required,
});
const NOTE = {
  type: 3,
  name: "note",
  description: "What it's for. They can read this",
  max_length: MAX_NOTE,
};

/**
 * Discord shows it to people who can manage the server, until someone changes
 * that in its settings. Who may really use it is up to the site.
 */
export const GIFT_COMMAND = {
  name: "gift",
  description: "Give boxes and cards from Anistub",
  default_member_permissions: String(MANAGE_SERVER),
  options: [
    {
      type: 1,
      name: "boxes",
      description: "Give someone boxes to open on Anistub",
      options: [
        person("Who gets them", true),
        {
          type: 4,
          name: "amount",
          description: "How many boxes",
          required: true,
          min_value: 1,
          max_value: MAX_BOXES,
        },
        NOTE,
      ],
    },
    {
      type: 1,
      name: "card",
      description: "Give someone a card. You'll see it first",
      options: [
        person("Who gets it", true),
        {
          type: 3,
          name: "character",
          description: "Their name",
          required: true,
          max_length: MAX_QUERY,
        },
        {
          type: 3,
          name: "rarity",
          description: "How rare the card is",
          required: true,
          choices: RARITIES.map((value) => ({
            name: RARITY_INFO[value].label,
            value,
          })),
        },
        NOTE,
      ],
    },
    {
      type: 1,
      name: "log",
      description: "See what was given, and who used Shasho to run the server",
      options: [person("Only what they gave or got", false)],
    },
  ],
};

/** What a button or menu does, with what it needs. */
export type GiftPress =
  | { action: "give"; logId: number; characterId: number }
  | { action: "pick"; logId: number }
  | { action: "cancel" }
  | { action: "older"; before: number; person: string | null };

export function readGiftPress(id: string): GiftPress | null {
  if (id === "gift:cancel") return { action: "cancel" };
  const [, action, first, second] =
    /^gift:([a-z]+):(\d{1,9})(?::(\d{1,20}))?$/.exec(id) ?? [];
  if (action === "give" && second && second.length <= 9) {
    return { action, logId: Number(first), characterId: Number(second) };
  }
  if (action === "pick" && !second) return { action, logId: Number(first) };
  if (action === "older") {
    return { action, before: Number(first), person: second ?? null };
  }
  return null;
}

const quote = (note: string) => (note ? `"${escapeMarkdown(note)}"` : "");
export const boxes = (amount: number) =>
  `${amount} gift box${amount === 1 ? "" : "es"}`;
const lines = (...parts: (string | false)[]) =>
  text(parts.filter(Boolean).join("\n"));

/** Discord allows this many choices in a menu, and this long. */
const MAX_CHOICES = 25;
const MAX_LABEL = 100;
const label = (value: string) => value.slice(0, MAX_LABEL).toWellFormed();

/** Shows an admin the card before they give it. */
export function cardPreview(
  logId: number,
  { receiver, rarity, note }: CardGift,
  chosen: Candidate,
  all: Candidate[],
): Message {
  const about = lines(
    `### ${escapeMarkdown(chosen.name)}`,
    escapeMarkdown(displayTitle(chosen.series)),
    `**${RARITY_INFO[rarity].label}**, for <@${receiver}>`,
    quote(note),
  );
  return onlyYou(
    message(SKY, [
      {
        type: 9,
        components: [about],
        accessory: { type: 11, media: { url: chosen.image } },
      },
      ...(all.length > 1
        ? [
            row({
              type: 3,
              custom_id: `gift:pick:${logId}`,
              placeholder: "Someone else with that name?",
              options: all.slice(0, MAX_CHOICES).map((character) => ({
                label: label(character.name),
                description: label(displayTitle(character.series)),
                value: String(character.id),
              })),
            }),
          ]
        : []),
      row(
        button("Give this card", `gift:give:${logId}:${chosen.id}`, "green"),
        button("Cancel", "gift:cancel"),
      ),
    ]),
  );
}

/** Tells someone what they got, in private. Never says who gave it. */
export function giftNews(site: string, what: string, note: string): Message {
  return message(SUN, [
    lines("### A gift from the Anistub team", `You got ${what}!`, quote(note)),
    row(link("Open Anistub", `${site}/box`)),
  ]);
}

/** Tells whoever asked why nothing was given. */
export function refusal(
  why: Refusal,
  {
    kind,
    receiver,
    left,
    site,
  }: {
    kind: GiftKind;
    receiver: string;
    left: number;
    site: string;
  },
  now = new Date(),
): string {
  switch (why) {
    case "not_admin":
      return "Only Anistub's admins can do that. If you are one, connect this Discord account in your account settings on Anistub.";
    case "no_account":
      return `Nothing was given: <@${receiver}> has no Anistub account with this Discord connected. They can sign in with Discord on ${site}, or connect it in their account settings.`;
    case "self":
      return "Nothing was given: you can't give gifts to yourself.";
    case "banned":
      return `Nothing was given: <@${receiver}> is banned on Anistub.`;
    case "muted":
      return `Nothing was given: <@${receiver}> is muted on Anistub.`;
    case "giver_muted":
      return "Nothing was given: you can't give gifts while you're muted on Anistub.";
    case "over_limit": {
      const limit = DAILY_LIMITS[kind];
      const what = kind === "boxes" ? "boxes" : "cards";
      return `Nothing was given: you can give ${limit} ${what} a day, and have ${left} left. You get new ones <t:${nextBoxAt(now)}:R>.`;
    }
  }
}

const REASONS: Partial<Record<LogResult, string>> = {
  not_admin: "they're not an admin",
  no_account: "no Anistub account",
  self: "it was for themselves",
  banned: "banned on Anistub",
  muted: "muted on Anistub",
  giver_muted: "they're muted on Anistub",
  over_limit: "over the daily limit",
  not_allowed: "not allowed",
};

function logLine(entry: LogEntry): string {
  const { command, result, actor, receiver, channelId, opened } = entry;
  const what =
    command === "gift boxes"
      ? `**${boxes(entry.amount ?? 0)}**`
      : `a card of **${escapeMarkdown(entry.character ?? "")}**${entry.rarity ? ` (${RARITY_INFO[entry.rarity].label})` : ""}`;
  const isGiven = result === "given";
  const deed =
    command === "gift boxes" || command === "gift card"
      ? `${isGiven ? "gave" : "tried to give"} <@${receiver}> ${what}`
      : `${result === "used" ? "used" : "tried"} \`/${command}\``;
  const reason = REASONS[result];
  const at = `<t:${Math.floor(entry.at.getTime() / 1000)}:f>`;
  return [
    `<@${actor}> ${deed}${opened === null ? "" : `, ${opened} opened`}${reason ? `. Refused: ${reason}` : ""}`,
    quote(entry.note),
    `-# ${at}${channelId ? ` in <#${channelId}>` : ""}`,
  ]
    .filter(Boolean)
    .join("\n");
}

/** A page of the log, for admins only. */
export function giftLog(
  entries: LogEntry[],
  hasOlder: boolean,
  person: string | null,
): Message {
  const last = entries.at(-1);
  return onlyYou(
    message(SKY, [
      text(`### Shasho's log${person ? ` about <@${person}>` : ""}`),
      ...(entries.length > 0
        ? entries.map((entry) => text(logLine(entry)))
        : [text("There's nothing here yet.")]),
      ...(hasOlder && last
        ? [
            row(
              button(
                "Older",
                `gift:older:${last.id}${person ? `:${person}` : ""}`,
              ),
            ),
          ]
        : []),
    ]),
  );
}
