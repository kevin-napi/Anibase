import { createPublicKey, verify } from "node:crypto";
import { answerGift, readCaller, type Gifts } from "./discord-gifts.ts";
import type { LookedUp } from "./look-up.ts";
import { isSearchable, parseQuery } from "./search.ts";
import { GIFT_COMMAND } from "./shasho-gifts.ts";
import {
  about,
  canPost,
  COMMANDS,
  mediaCard,
  note,
  ONLY_YOU,
  onlyYou,
  POSTS,
  readPress,
  ROLE_NAMES,
  roles,
  rules,
  welcome,
  testEpisode,
  type Message,
  type NewEpisode,
  type Post,
  type RoleIds,
} from "./shasho.ts";
import { MEDIA_KINDS, type MediaKind } from "./types.ts";

/** Something filled in for a command. Its parts have options of their own. */
export type Option = { name: string; value?: unknown; options?: Option[] };

/** What we use of what Discord sends when someone presses or types something. */
export type Interaction = {
  id: string;
  /** 1 is a ping, 2 a command and 3 a pressed button or used menu. */
  type: number;
  application_id: string;
  /** What Shasho may do in this channel. */
  app_permissions?: string;
  token: string;
  guild_id?: string;
  /** Types 10 to 12 are threads. */
  channel?: { id: string; type?: number; parent_id?: string | null };
  member?: { user: { id: string }; roles: string[]; permissions: string };
  data?: {
    name?: string;
    custom_id?: string;
    options?: Option[];
    /** What was chosen in a menu. */
    values?: string[];
  };
};

/** What we answer right away, and what's left to do after that. */
export type Answer = {
  body: { type: number; data?: object };
  later?: () => Promise<void>;
};

const API = "https://discord.com/api/v10";
const TOO_OLD = 5 * 60; // In seconds.

/** Discord signs its requests. Anyone else could post to our address too. */
export function isFromDiscord(
  publicKey: string,
  headers: Headers,
  body: string,
  now = Date.now(),
): boolean {
  const signature = headers.get("x-signature-ed25519") ?? "";
  const timestamp = headers.get("x-signature-timestamp") ?? "";
  if (!/^[\da-f]{128}$/i.test(signature) || !/^\d{1,12}$/.test(timestamp)) {
    return false;
  }
  // Someone who got hold of an old request can't send it again.
  if (Math.abs(now / 1000 - Number(timestamp)) > TOO_OLD) return false;
  const key = createPublicKey({
    format: "jwk",
    key: {
      kty: "OKP",
      crv: "Ed25519",
      x: Buffer.from(publicKey, "hex").toString("base64url"),
    },
  });
  return verify(
    null,
    Buffer.from(timestamp + body),
    key,
    Buffer.from(signature, "hex"),
  );
}

export class DiscordError extends Error {
  status: number;
  /** Says what's wrong, if Discord itself answered. */
  code: number | null;

  constructor(status: number, answer: string) {
    super(`Discord responded with ${status}: ${answer.slice(0, 300)}`);
    this.status = status;
    this.code = Number(/"code": ?(\d+)/.exec(answer)?.[1]) || null;
  }
}

export type Api = <T>(
  method: string,
  path: string,
  body?: object,
) => Promise<T>;

export const createApi =
  (token: string): Api =>
  async (method, path, body) => {
    const response = await fetch(API + path, {
      method,
      headers: {
        Authorization: `Bot ${token}`,
        "User-Agent": "DiscordBot (https://anibase-brown.vercel.app, 1.0)",
        "Content-Type": "application/json",
      },
      body: body && JSON.stringify(body),
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) {
      throw new DiscordError(response.status, await response.text());
    }
    return response.status === 204 ? undefined : await response.json();
  };

type Role = {
  id: string;
  name: string;
  permissions: string;
  managed: boolean;
};

/** Something that went wrong in a way people can fix. */
class Problem extends Error {}

// What ordinary members may do: see, read, write, react, listen and speak.
// https://discord.com/developers/docs/topics/permissions
const ORDINARY = [
  0, 6, 9, 10, 11, 14, 15, 16, 18, 20, 21, 25, 26, 31, 32, 35, 36, 37, 38, 39,
  42, 45, 46, 49, 50,
].reduce((all, bit) => all | (BigInt(1) << BigInt(bit)), BigInt(0));

const getRoles = (api: Api, guild: string) =>
  api<Role[]>("GET", `/guilds/${guild}/roles`);

/** Anyone can take these roles, so none may do more than members should. */
function checkHarmless(
  { name, permissions, managed }: Role,
  all: Role[],
  guild: string,
) {
  // Everybody has the role with the server's own id.
  const everyone = all.find(({ id }) => id === guild)?.permissions ?? "0";
  const extra = BigInt(permissions) & ~BigInt(everyone) & ~ORDINARY;
  if (managed || extra !== BigInt(0)) {
    throw new Problem(
      `The role **${name}** can do more than I should hand out. A moderator can rename it or take its extra permissions away, then try again.`,
    );
  }
}

/** Finds the roles that Shasho hands out, and makes the missing ones. */
async function ensureRoles(api: Api, guild: string): Promise<RoleIds> {
  const existing = await getRoles(api, guild);
  const found = ROLE_NAMES.map((name) =>
    existing.find((role) => role.name === name),
  );
  for (const role of found) if (role) checkHarmless(role, existing, guild);
  const ids: string[] = [];
  for (const [i, name] of ROLE_NAMES.entries()) {
    const role =
      found[i] ??
      (await api<Role>("POST", `/guilds/${guild}/roles`, {
        name,
        permissions: "0",
        mentionable: false,
      }));
    ids.push(role.id);
  }
  const [passenger, ...pings] = ids;
  return { passenger, pings };
}

const REPLY = 4;
const reply = (message: Message): Answer => ({
  body: { type: REPLY, data: onlyYou(message) },
});

/** Discord can't hide an answer that already began in public. */
const forAll = (message: Message): Message => ({
  ...message,
  flags: message.flags & ~ONLY_YOU,
});

/** Returns what to answer, or null to leave everything as it is. */
type Work = () => Promise<string | Message | null>;
type LaterOptions = {
  /** Whether everyone in the channel sees the answer. */
  isPublic?: boolean;
  /** Whether it replaces the message with the button. */
  isUpdate?: boolean;
  /** What to say when something breaks. */
  trouble?: string;
};
export type ReplyLater = (work: Work, options?: LaterOptions) => Answer;

/** Buys time: Discord wants an answer within three seconds. */
function replyLater(
  { application_id, token }: Interaction,
  api: Api,
  work: Work,
  {
    isPublic = false,
    isUpdate = false,
    trouble = "This train is delayed. Try again in a minute.",
  }: LaterOptions = {},
): Answer {
  return {
    body: isUpdate
      ? { type: 6 }
      : { type: 5, data: isPublic ? {} : { flags: ONLY_YOU } },
    later: async () => {
      const result = await work().catch((error) => {
        if (error instanceof Problem) return error.message;
        console.error("Shasho could not finish something", error);
        return error instanceof DiscordError && error.status === 403
          ? "I'm not allowed to do that here. A moderator can check that I have **Manage Roles**, that my role is above the ones I hand out, and that I can post in this channel."
          : trouble;
      });
      if (result === null) return;
      const answer = typeof result === "string" ? note(result) : result;
      await api(
        "PATCH",
        `/webhooks/${application_id}/${token}/messages/@original`,
        isPublic ? forAll(answer) : answer,
      );
    },
  };
}

/** Shasho needs these in a channel to announce something there. */
const NEEDED = [
  [10, "View Channel"],
  [11, "Send Messages"],
] as const;
const ADMINISTRATOR = 3;
const MENTION_ROLES = 17;

/** Remembers where new episodes go. The rest of the code is in timetable.ts. */
export type EpisodeChannels = {
  save: (guild: string, channel: string, role: string) => Promise<void>;
  /** False if there was none. */
  remove: (guild: string) => Promise<boolean>;
  /** What aired last, to show what an announcement looks like. */
  latest: () => Promise<NewEpisode | undefined>;
};

const isAllowed = ({ app_permissions = "0" }: Interaction, bit: number) =>
  [bit, ADMINISTRATOR].some(
    (bit) => (BigInt(app_permissions) >> BigInt(bit)) % BigInt(2) !== BigInt(0),
  );

function checkCanPost(interaction: Interaction) {
  const missing = NEEDED.filter(([bit]) => !isAllowed(interaction, bit));
  if (missing.length > 0) {
    throw new Problem(
      `I can't post in this channel yet. In its settings, under Permissions, turn on ${missing.map(([, name]) => `**${name}**`).join(" and ")} for me, then try again.`,
    );
  }
}

async function startEpisodes(
  interaction: Interaction,
  api: Api,
  channels: EpisodeChannels,
  guild: string,
  channel: string,
): Promise<string> {
  checkCanPost(interaction);
  const { pings } = await ensureRoles(api, guild);
  await channels.save(guild, channel, pings[0]);
  const done = `All set! From now on I'll announce new episodes here, for <@&${pings[0]}>.`;
  return isAllowed(interaction, MENTION_ROLES)
    ? done
    : `${done}\n\nOne thing left: I'm not allowed to notify that role yet. In this channel's settings, under Permissions, turn on **Mention @\u200beveryone, @\u200bhere, and All Roles** for me. Nobody else needs it.`;
}

export type LookUp = (kind: MediaKind, q: string) => Promise<LookedUp | null>;

const NOT_FOUND = note("I don't know that one. Try a newer message of mine.");

export function answer(
  interaction: Interaction,
  {
    site,
    botToken,
    channels,
    lookUp,
    gifts,
  }: {
    site: string;
    botToken: string;
    channels: EpisodeChannels;
    lookUp: LookUp;
    /** Left out until our own server is known. */
    gifts?: Gifts;
  },
): Answer {
  const api = createApi(botToken);
  const { type, guild_id: guild, member, channel, data } = interaction;

  // Discord pings when someone saves our address in the app's settings, so
  // that's also when it learns the commands.
  if (type === 1) {
    return {
      body: { type: 1 },
      later: async () => {
        const app = `/applications/${interaction.application_id}`;
        await api("PUT", `${app}/commands`, COMMANDS);
        if (gifts) {
          const path = `${app}/guilds/${gifts.server}/commands`;
          await api("PUT", path, [GIFT_COMMAND]);
        }
      },
    };
  }
  if (!guild || !member) return reply(note("I only work in servers."));

  const kind = MEDIA_KINDS.find((kind) => type === 2 && kind === data?.name);
  if (kind) {
    const typed = data?.options?.find(({ name }) => name === "title")?.value;
    const q = parseQuery(typeof typed === "string" ? typed : "");
    if (!isSearchable(q)) {
      return reply(note("Type a bit more of the title, then I can look."));
    }
    const work = async () => {
      const media = await lookUp(kind, q);
      return media
        ? mediaCard(site, kind, q, media)
        : `I can't find that ${kind}. Check the spelling, or try its Japanese name.`;
    };
    return replyLater(interaction, api, work, { isPublic: true });
  }

  const isGift =
    type === 2
      ? data?.name === "gift"
      : type === 3 && data?.custom_id?.startsWith("gift:");
  if (isGift) {
    return answerGift(interaction, gifts, {
      api,
      site,
      reply,
      replyLater: (work, options) =>
        replyLater(interaction, api, work, options),
    });
  }

  // Everything else that's typed is for whoever runs the server. In our own
  // server, we keep track of it.
  const log = async (result: "used" | "not_allowed") => {
    if (!data?.name || gifts?.server !== guild) return;
    const { logCommand } = await gifts.load();
    const caller = readCaller(interaction, guild, member.user.id);
    const [option] = data.options ?? [];
    const what =
      data.name === "post"
        ? POSTS.find((post) => post === option?.value)
        : option?.name;
    await logCommand(
      caller,
      [data.name, what].filter(Boolean).join(" "),
      result,
    );
  };
  const refuse = (why: string): Answer => ({
    ...reply(note(why)),
    ...(gifts?.server === guild && { later: () => log("not_allowed") }),
  });
  /**
   * Nothing happens unless it could be written down first. In our own server,
   * whoever is muted on the site can't have her post instead.
   */
  const run = (work: Work) =>
    replyLater(interaction, api, async () => {
      if (gifts?.server === guild) {
        const { isMuted } = await gifts.load();
        if (await isMuted(member.user.id)) {
          await log("not_allowed");
          return "You can't use that while you're muted or banned on Anistub.";
        }
      }
      await log("used");
      return work();
    });

  if (type === 2 && !canPost(member.permissions)) {
    return refuse("Only people who can manage the server can do that.");
  }
  if (type === 2 && data?.name === "episodes" && channel) {
    const wanted = data.options?.[0]?.name;
    if (wanted !== "stop" && [10, 11, 12].includes(channel.type ?? 0)) {
      return refuse("Use that in a normal channel, not in a thread.");
    }
    if (wanted === "start") {
      return run(() =>
        startEpisodes(interaction, api, channels, guild, channel.id),
      );
    }
    if (wanted === "test") {
      return run(async () => {
        checkCanPost(interaction);
        const episode = await channels.latest();
        if (!episode) return "Nothing aired lately, so I have no example.";
        const path = `/channels/${channel.id}/messages`;
        await api("POST", path, testEpisode(site, episode));
        return "Posted a test! Nobody was notified.";
      });
    }
    if (wanted === "stop") {
      return run(async () =>
        (await channels.remove(guild))
          ? "Okay, no more new episodes. Use `/episodes start` to bring them back."
          : "I wasn't announcing new episodes.",
      );
    }
  }
  if (type === 2 && data?.name === "post" && channel) {
    const wanted = data.options?.find(({ name }) => name === "message")?.value;
    const post = POSTS.find((post) => post === wanted);
    if (!post) return reply(NOT_FOUND);
    return run(async () => {
      const ids = await ensureRoles(api, guild);
      const messages: Record<Post, () => Message> = {
        welcome: () => welcome(site, ids),
        rules: () => rules(ids.passenger),
        roles: () => roles(ids.pings),
      };
      // As a message of its own, not as an answer to whoever asked.
      await api("POST", `/channels/${channel.id}/messages`, messages[post]());
      return "Posted!";
    });
  }

  const press = type === 3 ? readPress(data?.custom_id ?? "") : null;
  if (!press) return reply(NOT_FOUND);
  if (press.action === "rules") return reply(rules(press.passenger));
  if (press.action === "about") return reply(about(site));
  if (press.action === "roles") return reply(roles(press.pings));

  const { action, role } = press;
  const has = member.roles.includes(role);
  if (action === "read" && has) {
    return reply(note("You're already aboard. Enjoy the ride!"));
  }
  return replyLater(interaction, api, async () => {
    if (!has) {
      // The role may have changed since the button was posted.
      const all = await getRoles(api, guild);
      const wanted = all.find(({ id }) => id === role);
      if (!wanted) {
        throw new Problem(
          "That role is gone. A moderator can bring it back by using `/post` again.",
        );
      }
      checkHarmless(wanted, all, guild);
    }
    await api(
      has ? "DELETE" : "PUT",
      `/guilds/${guild}/members/${member.user.id}/roles/${role}`,
    );
    if (action === "read") return "Ticket punched. Welcome aboard!";
    return has
      ? `Okay, no more news about <@&${role}>.`
      : `Done! I'll let you know about <@&${role}>. Press the button again to stop.`;
  });
}
