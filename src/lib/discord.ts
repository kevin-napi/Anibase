import { createPublicKey, verify } from "node:crypto";
import {
  about,
  canPost,
  COMMANDS,
  note,
  onlyYou,
  POSTS,
  readPress,
  ROLE_NAMES,
  roles,
  rules,
  welcome,
  type Message,
  type Post,
  type RoleIds,
} from "./shasho.ts";

/** What we use of what Discord sends when someone presses or types something. */
export type Interaction = {
  /** 1 is a ping, 2 a command and 3 a pressed button. */
  type: number;
  application_id: string;
  token: string;
  guild_id?: string;
  channel?: { id: string };
  member?: { user: { id: string }; roles: string[]; permissions: string };
  data?: {
    name?: string;
    custom_id?: string;
    options?: { name: string; value: unknown }[];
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

class DiscordError extends Error {
  readonly status: number;

  constructor(status: number, reason: string) {
    super(`Discord responded with ${status}: ${reason}`);
    this.status = status;
  }
}

type Api = <T>(method: string, path: string, body?: object) => Promise<T>;

const createApi =
  (token: string): Api =>
  async (method, path, body) => {
    const response = await fetch(API + path, {
      method,
      headers: {
        Authorization: `Bot ${token}`,
        "Content-Type": "application/json",
      },
      body: body && JSON.stringify(body),
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) {
      const reason = (await response.text()).slice(0, 300);
      throw new DiscordError(response.status, reason);
    }
    return response.status === 204 ? undefined : await response.json();
  };

type Role = {
  id: string;
  name: string;
  permissions: string;
  managed: boolean;
};

/** Finds the roles that Shasho hands out, and makes the missing ones. */
async function ensureRoles(api: Api, guild: string): Promise<RoleIds> {
  const existing = await api<Role[]>("GET", `/guilds/${guild}/roles`);
  // Everybody has the role with the server's own id.
  const everyone = existing.find(({ id }) => id === guild)?.permissions ?? "0";
  // Anyone can take these, so a role that can do more than others won't do.
  const isHarmless = ({ permissions, managed }: Role) =>
    !managed && (BigInt(permissions) & ~BigInt(everyone)) === BigInt(0);
  const ids: string[] = [];
  for (const name of ROLE_NAMES) {
    const role =
      existing.find((role) => role.name === name && isHarmless(role)) ??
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

/** Buys time: Discord wants an answer within three seconds. */
function replyLater(
  { application_id, token }: Interaction,
  api: Api,
  work: () => Promise<string>,
): Answer {
  return {
    body: { type: 5, data: { flags: note("").flags } },
    later: async () => {
      const content = await work().catch((error) => {
        console.error("Shasho could not finish something", error);
        return error instanceof DiscordError && error.status === 403
          ? "I'm not allowed to do that here. A moderator can check that I have **Manage Roles**, that my role is above the ones I hand out, and that I can post in this channel."
          : "This train is delayed. Try again in a minute.";
      });
      await api(
        "PATCH",
        `/webhooks/${application_id}/${token}/messages/@original`,
        note(content),
      );
    },
  };
}

const NOT_FOUND = note("I don't know that one. Try a newer message of mine.");

export function answer(
  interaction: Interaction,
  { site, botToken }: { site: string; botToken: string },
): Answer {
  const api = createApi(botToken);
  const { type, guild_id: guild, member, channel, data } = interaction;

  // Discord pings when someone saves our address in the app's settings, so
  // that's also when it learns the commands.
  if (type === 1) {
    return {
      body: { type: 1 },
      later: () =>
        api(
          "PUT",
          `/applications/${interaction.application_id}/commands`,
          COMMANDS,
        ),
    };
  }
  if (!guild || !member) return reply(note("I only work in servers."));

  if (type === 2 && data?.name === "post" && channel) {
    if (!canPost(member.permissions)) {
      return reply(note("Only people who can manage the server can do that."));
    }
    const wanted = data.options?.find(({ name }) => name === "message")?.value;
    const post = POSTS.find((post) => post === wanted);
    if (!post) return reply(NOT_FOUND);
    return replyLater(interaction, api, async () => {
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
