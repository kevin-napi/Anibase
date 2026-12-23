import { cleanText } from "./text.ts";

export const MAX_MESSAGE = 2000;
export const MESSAGES_PER_PAGE = 50;
export const CONVERSATIONS_PER_PAGE = 20;
export const MAX_MESSAGES_PER_10_MINUTES = 30;

/** Where the messages with someone are, by their user id. */
export const conversationHref = (userId: string) => `/messages/${userId}`;

export type Message = {
  id: number;
  /** Written by whoever is looking. */
  isOwn: boolean;
  /** Null once a moderator removed it. */
  body: string | null;
  at: Date;
};

/** Part of a conversation, oldest first. */
export type MessagePage = { messages: Message[]; hasOlder: boolean };

/**
 * Ids come from Better Auth, and send keys from the browser; this only keeps
 * nonsense away from the database.
 */
export const isUserId = (value: unknown): value is string =>
  typeof value === "string" && /^[\w-]{1,64}$/.test(value);

export const messageLength = (text: string) => [...text].length;

/** Checks a submitted message. */
export function parseMessage(
  input: unknown,
): { body: string } | { error: string } {
  const body = typeof input === "string" ? cleanText(input) : "";
  if (!body) return { error: "Write something first." };
  const length = messageLength(body);
  if (length > MAX_MESSAGE) {
    return {
      error: `Keep messages to ${MAX_MESSAGE} characters. This one has ${length}.`,
    };
  }
  return { body };
}

/** Adds the latest messages to the ones someone already sees. */
export function addLatest(
  shown: MessagePage,
  latest: MessagePage,
): MessagePage {
  const newest = shown.messages.at(-1);
  const oldest = latest.messages.at(0);
  if (!newest || !oldest) return newest ? shown : latest;
  // So much came in that some in between are missing: start over from here.
  if (latest.hasOlder && oldest.id > newest.id) return latest;
  const all = new Map(
    [...shown.messages, ...latest.messages].map((item) => [item.id, item]),
  );
  const messages = [...all.values()]
    // Anything older than what's shown is left for the button that loads it.
    .filter(({ id }) => id >= shown.messages[0].id)
    .sort((a, b) => a.id - b.id);
  return { messages, hasOlder: shown.hasOlder };
}

export function addOlder(shown: MessagePage, older: MessagePage): MessagePage {
  const oldest = shown.messages.at(0)?.id ?? Infinity;
  return {
    messages: [
      ...older.messages.filter(({ id }) => id < oldest),
      ...shown.messages,
    ],
    hasOlder: older.hasOlder,
  };
}
