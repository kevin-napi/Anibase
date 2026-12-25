import type {
  Answer,
  Api,
  Interaction,
  Option,
  ReplyLater,
} from "./discord.ts";
import type * as GiftData from "./gift-data.ts";
import {
  MAX_BOXES,
  MAX_NOTE,
  type BoxesGift,
  type Caller,
  type CardGift,
} from "./gifts.ts";
import { RARITIES, RARITY_INFO } from "./loot.ts";
import { isSearchable, parseQuery } from "./search.ts";
import {
  boxes,
  cardPreview,
  giftLog,
  giftNews,
  readGiftPress,
  refusal,
} from "./shasho-gifts.ts";
import { escapeMarkdown, note, text, type Message } from "./shasho.ts";
import { cleanText } from "./text.ts";

/** Gives boxes and cards, and logs what people do with Shasho's commands. */
export type Gifts = {
  /** The id of our own server, the only one with /gift. */
  server: string;
  /** Loaded when needed, so it doesn't slow down everything else. */
  load: () => Promise<
    Pick<
      typeof GiftData,
      | "giveBoxes"
      | "askCard"
      | "getAskedCard"
      | "giveCard"
      | "findCharacters"
      | "getGiftLog"
      | "logCommand"
      | "isMuted"
    >
  >;
};

export const readCaller = (
  { id, channel }: Interaction,
  guildId: string,
  discordId: string,
): Caller => ({
  interactionId: id,
  discordId,
  guildId,
  channelId: channel?.id ?? null,
});

const valueOf = (options: Option[] | undefined, name: string) =>
  options?.find((option) => option.name === name)?.value;
const isId = (value: unknown): value is string =>
  typeof value === "string" && /^\d{1,20}$/.test(value);

/** Notes are one line. */
const readNote = (options: Option[] | undefined) =>
  cleanText(valueOf(options, "note") ?? "")
    .replace(/\s+/g, " ")
    .slice(0, MAX_NOTE)
    .toWellFormed();

// Discord checks these too, but it's what people get.
function readBoxes(options: Option[] | undefined): BoxesGift | null {
  const receiver = valueOf(options, "person");
  const amount = Number(valueOf(options, "amount"));
  if (!isId(receiver) || !Number.isInteger(amount)) return null;
  if (amount < 1 || amount > MAX_BOXES) return null;
  return { receiver, amount, note: readNote(options) };
}
function readCard(options: Option[] | undefined): CardGift | null {
  const receiver = valueOf(options, "person");
  const typed = valueOf(options, "character");
  const rarity = RARITIES.find((key) => key === valueOf(options, "rarity"));
  const character = parseQuery(typeof typed === "string" ? typed : "");
  if (!isId(receiver) || !rarity || !isSearchable(character)) return null;
  return { receiver, character, rarity, note: readNote(options) };
}

/** Tells only the receiver. Returns how that went, for the admin. */
async function tell(
  api: Api,
  { channel }: Interaction,
  receiver: string,
  news: Message,
): Promise<string> {
  try {
    const dm = await api<{ id: string }>("POST", "/users/@me/channels", {
      recipient_id: receiver,
    });
    await api("POST", `/channels/${dm.id}/messages`, news);
    return "I told them in a private message.";
  } catch (error) {
    // Usually because they don't take messages from people in this server.
    console.error("Shasho could not send a private message", error);
  }
  // A thread can't have threads of its own.
  const isThread = [10, 11, 12].includes(channel?.type ?? 0);
  const parent = isThread ? channel?.parent_id : channel?.id;
  let thread: string | null = null;
  try {
    if (!parent) throw new Error("There is no channel for a thread");
    const made = await api<{ id: string }>(
      "POST",
      `/channels/${parent}/threads`,
      { name: "A gift for you", type: PRIVATE_THREAD, invitable: false },
    );
    thread = made.id;
    await api("PUT", `/channels/${thread}/thread-members/${receiver}`);
    await api("POST", `/channels/${thread}/messages`, {
      ...news,
      components: [text(`<@${receiver}>`), ...news.components],
      allowed_mentions: { parse: [], users: [receiver] },
    });
    return `I can't send them private messages, so I told them in a private thread: <#${thread}>. If they can't see this channel, they can't see that either, so let them know yourself.`;
  } catch (error) {
    console.error("Shasho could not make a private thread", error);
    // Nobody needs an empty one. She may not be allowed to do this.
    if (thread) await api("DELETE", `/channels/${thread}`).catch(() => {});
    return "I couldn't tell them, though, so let them know yourself. I need **Create Private Threads** and **Send Messages in Threads** for people who don't take private messages.";
  }
}
const PRIVATE_THREAD = 12;

/** Once something may have been given, trying again could give it twice. */
const UNSURE =
  "Something went wrong. Look in `/gift log` before you try again, as it may have been given.";
const INCOMPLETE = note(
  "Something's missing. Pick a person, and type a bit more of the name for a card.",
);
const EXPIRED = "That took too long. Use `/gift card` again.";

/** Answers /gift and its buttons. All of it is for the admin only. */
export function answerGift(
  interaction: Interaction,
  gifts: Gifts | undefined,
  {
    api,
    site,
    reply,
    replyLater,
  }: {
    api: Api;
    site: string;
    reply: (message: Message) => Answer;
    replyLater: ReplyLater;
  },
): Answer {
  const { type, guild_id: guild, member, data } = interaction;
  if (!gifts || !guild || !member || guild !== gifts.server) {
    return reply(note("Gifts only work in Anistub's own server."));
  }
  const caller = readCaller(interaction, guild, member.user.id);

  const showLog = (
    person: string | null,
    before: number | null,
    options?: Parameters<ReplyLater>[1],
  ) =>
    replyLater(async () => {
      const { getGiftLog } = await gifts.load();
      const page = await getGiftLog(caller, { person, before });
      return page
        ? giftLog(page.entries, page.hasOlder, person)
        : "Only Anistub's admins can see that.";
    }, options);

  if (type === 2) {
    const [{ name, options } = { name: "" }] = data?.options ?? [];
    if (name === "boxes") {
      const wanted = readBoxes(options);
      if (!wanted) return reply(INCOMPLETE);
      const { receiver, amount } = wanted;
      return replyLater(
        async () => {
          const { giveBoxes } = await gifts.load();
          const given = await giveBoxes(caller, wanted);
          if (given.result === "repeat") return null;
          if (given.result !== "given") {
            const { result, left } = given;
            return refusal(result, { kind: "boxes", receiver, left, site });
          }
          const what = `**${boxes(amount)}**`;
          const news = giftNews(site, `${what} to open`, wanted.note);
          const told = await tell(api, interaction, receiver, news);
          return `Gave ${what} to <@${receiver}>. ${told}`;
        },
        { trouble: UNSURE },
      );
    }
    if (name === "card") {
      const wanted = readCard(options);
      if (!wanted) return reply(INCOMPLETE);
      return replyLater(async () => {
        const { askCard, findCharacters } = await gifts.load();
        const asked = await askCard(caller, wanted);
        if (asked.result === "repeat") return null;
        if (asked.result !== "asked") {
          const { receiver } = wanted;
          const { result, left } = asked;
          return refusal(result, { kind: "card", receiver, left, site });
        }
        const found = await findCharacters(wanted.character);
        return found.length > 0
          ? cardPreview(asked.logId, wanted, found[0], found)
          : "I can't find that character. Check the spelling, or try only their first or last name.";
      });
    }
    if (name === "log") {
      const person = valueOf(options, "person");
      return showLog(isId(person) ? person : null, null);
    }
    return reply(INCOMPLETE);
  }

  const press = readGiftPress(data?.custom_id ?? "");
  if (press?.action === "older") {
    return showLog(press.person, press.before, { isUpdate: true });
  }
  if (press?.action === "pick") {
    const characterId = Number(data?.values?.[0]);
    return replyLater(
      async () => {
        const { getAskedCard, findCharacters } = await gifts.load();
        const card = await getAskedCard(caller, press.logId);
        if (!card) return EXPIRED;
        const found = await findCharacters(card.character);
        const chosen = found.find(({ id }) => id === characterId);
        return chosen ? cardPreview(press.logId, card, chosen, found) : EXPIRED;
      },
      { isUpdate: true },
    );
  }
  if (press?.action === "give") {
    const { logId, characterId } = press;
    return replyLater(
      async () => {
        const { giveCard } = await gifts.load();
        const given = await giveCard(caller, logId, characterId);
        if (given.result === "repeat") return null;
        if (given.result === "expired") return EXPIRED;
        if (given.result === "unknown_character") {
          return "Nothing was given: I can't find that character on AniList right now. Use `/gift card` again.";
        }
        if (given.result !== "given") {
          const { result, receiver, left } = given;
          return refusal(result, { kind: "card", receiver, left, site });
        }
        const { receiver, character, rarity, note } = given.card;
        const what = `a card of **${escapeMarkdown(character)}** (${RARITY_INFO[rarity].label})`;
        const news = giftNews(site, what, note);
        const told = await tell(api, interaction, receiver, news);
        return `Gave <@${receiver}> ${what}. ${told}`;
      },
      { isUpdate: true, trouble: UNSURE },
    );
  }
  // Type 7 replaces the message with the button.
  return {
    body: {
      type: 7,
      data: note(press ? "Okay, nothing was given." : EXPIRED),
    },
  };
}
