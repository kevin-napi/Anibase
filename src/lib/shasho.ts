/**
 * What Shasho, our Discord bot, says. Messages are Discord "components":
 * https://discord.com/developers/docs/components/reference
 */

import { displayTitle } from "./format.ts";
import type { Airing } from "./types";

/** Something Discord shows. Its types are numbers, named by the helpers. */
type Component = { type: number; [field: string]: unknown };
export type Message = {
  flags: number;
  components: Component[];
  /** Nobody gets notified unless their role is listed here. */
  allowed_mentions: { parse: []; roles?: string[] };
};

const COMPONENTS_V2 = 1 << 15;
/** Only the person who pressed the button sees it. */
export const ONLY_YOU = 1 << 6;

const SUN = 0xffd44f;
const SKY = 0x6fcbf6;

/** People pick these themselves, to hear about what they like. */
export const PING_ROLES = [
  "New episodes",
  "Upcoming anime",
  "Events",
  "Site updates",
] as const;
/** For people who read the rules, so a server can keep channels for them. */
export const PASSENGER_ROLE = "Passenger";
export const ROLE_NAMES = [PASSENGER_ROLE, ...PING_ROLES];
export type RoleIds = { passenger: string; pings: string[] };

const text = (content: string): Component => ({ type: 10, content });
const row = (...components: Component[]): Component => ({
  type: 1,
  components,
});
const STYLES = { blue: 1, gray: 2, green: 3 };
const button = (
  label: string,
  id: string,
  style: keyof typeof STYLES = "gray",
): Component => ({ type: 2, style: STYLES[style], label, custom_id: id });
const link = (label: string, url: string): Component => ({
  type: 2,
  style: 5,
  label,
  url,
});
const message = (color: number, components: Component[]): Message => ({
  flags: COMPONENTS_V2,
  components: [{ type: 17, accent_color: color, components }],
  allowed_mentions: { parse: [] },
});

export const onlyYou = (reply: Message): Message => ({
  ...reply,
  flags: reply.flags | ONLY_YOU,
});

export const note = (content: string): Message =>
  onlyYou({
    flags: COMPONENTS_V2,
    components: [text(content)],
    allowed_mentions: { parse: [] },
  });

/**
 * What a button does travels in its id, with the roles it needs, so renaming a
 * role doesn't break the buttons. Discord allows 100 characters.
 */
export type Press =
  | { action: "rules"; passenger: string }
  | { action: "about" }
  | { action: "roles"; pings: string[] }
  | { action: "read"; role: string }
  | { action: "toggle"; role: string };

const pressIds = {
  rules: (passenger: string) => `rules:${passenger}`,
  about: "about:",
  roles: (pings: string[]) => `roles:${pings.join(",")}`,
  read: (role: string) => `read:${role}`,
  toggle: (role: string) => `toggle:${role}`,
};

export function readPress(id: string): Press | null {
  const [action, rest = ""] = id.split(":");
  const roles = rest.split(",");
  if (action === "about") return { action };
  if (!roles.every((role) => /^\d{1,20}$/.test(role))) return null;
  if (action === "rules") return { action, passenger: roles[0] };
  if (action === "roles") return { action, pings: roles };
  if (action === "read" || action === "toggle") {
    return { action, role: roles[0] };
  }
  return null;
}

export const welcome = (site: string, roles: RoleIds): Message =>
  message(SUN, [
    {
      type: 12,
      items: [
        {
          media: { url: `${site}/discord/welcome.png` },
          description: "Welcome aboard! Tickets, please.",
        },
      ],
    },
    text(
      "I'm **Shasho**, the conductor here. I'll help you find your way around, " +
        "and let you pick what you want to hear about.\n\n" +
        "New here? Read the passenger rules, then pick your roles.",
    ),
    row(
      button("Passenger rules", pressIds.rules(roles.passenger), "blue"),
      button("How it works", pressIds.about),
      button("Pick your roles", pressIds.roles(roles.pings)),
      link("Open Anibase", site),
    ),
  ]);

export const rules = (passenger: string): Message =>
  message(SKY, [
    text(
      [
        "## Passenger rules",
        "1. **Be kind.** No harassment, hate or personal attacks.",
        "2. **Hide spoilers.** Write `||like this||`, and say which episode.",
        "3. **Keep it safe for everyone.** No adult content.",
        "4. **No spam or ads.**",
        "5. **Stay on track.** Post in the channel that fits.",
      ].join("\n"),
    ),
    { type: 14 },
    text(
      "-# Something wrong? Message a moderator. For something on the website, press Report there.",
    ),
    row(button("I've read them", pressIds.read(passenger), "green")),
  ]);

export const about = (site: string): Message =>
  message(SKY, [
    text(
      [
        "## How Anibase works",
        "**Keep a list.** Track the anime and manga you're on, and rate them. You can bring your list from MyAnimeList or AniList.",
        "**Rate every episode.** New episodes get a topic in the forum.",
        "**Open your daily box.** Collect characters, one box a day.",
        "**Find your people.** Add friends and see how similar your taste is.",
        "\nSigning in works with your Discord account.",
      ].join("\n"),
    ),
    row(link("Open Anibase", site)),
  ]);

export const roles = (pings: string[]): Message =>
  message(SKY, [
    text(
      "## What should I tell you about?\nPress a button to turn it on, and again to turn it off.",
    ),
    row(
      ...pings.map((id, i) =>
        button(PING_ROLES[i] ?? "?", pressIds.toggle(id)),
      ),
    ),
  ]);

/** An episode that just aired, and the forum topic about it. */
export type NewEpisode<
  T = Pick<Airing, "id" | "title" | "episode" | "isFinale">,
> = {
  airing: T;
  topicId: number | undefined;
  /** The address of its ticket, unless that couldn't be drawn. */
  picture: string | undefined;
};

/** Shows moderators what announcements look like, without notifying anyone. */
export function testEpisode(site: string, episode: NewEpisode): Message {
  const announcement = newEpisodes(site, [episode]);
  return {
    ...announcement,
    components: [
      text("**This is a test.** New episodes will look like this."),
      ...announcement.components,
    ],
  };
}

/** Discord takes 40 components in a message, and an episode uses 6. */
export const EPISODES_PER_MESSAGE = 6;

/** Announces up to EPISODES_PER_MESSAGE episodes, to a role if there is one. */
export function newEpisodes(
  site: string,
  episodes: NewEpisode[],
  role?: string,
): Message {
  const announce = ({ airing, topicId, picture }: NewEpisode): Component => {
    const { id, episode, isFinale } = airing;
    const title = escapeMarkdown(displayTitle(airing.title));
    const what = `${isFinale ? "the finale, " : ""}episode ${episode}`;
    return {
      type: 17,
      accent_color: SUN,
      components: [
        text(`### Now arriving: ${title}, ${what}`),
        ...(picture
          ? [
              {
                type: 12,
                items: [
                  {
                    media: { url: picture },
                    description: `${displayTitle(airing.title)}, ${what}`.slice(
                      0,
                      1024,
                    ),
                  },
                ],
              },
            ]
          : []),
        row(
          ...(topicId
            ? [link("Discuss and rate", `${site}/forum/topic/${topicId}`)]
            : []),
          link("Add to my list", `${site}/anime/${id}`),
        ),
      ],
    };
  };
  return {
    flags: COMPONENTS_V2,
    components: [
      ...(role ? [text(`<@&${role}>`)] : []),
      ...episodes.map(announce),
    ],
    allowed_mentions: { parse: [], ...(role && { roles: [role] }) },
  };
}

/** Titles such as "Oshi no Ko" come with characters that Discord styles. */
const escapeMarkdown = (value: string) =>
  value.replace(/[\\*_~`|<>[\]()#]/g, "\\$&");

/** What moderators can make Shasho post, as choices of the /post command. */
export const POSTS = ["welcome", "rules", "roles"] as const;
export type Post = (typeof POSTS)[number];

const MANAGE_SERVER = BigInt(1 << 5);

export const canPost = (permissions: string) =>
  (BigInt(permissions) & MANAGE_SERVER) !== BigInt(0);

export const COMMANDS = [
  {
    name: "post",
    description: "Post one of Shasho's messages in this channel",
    // Others don't see the command.
    default_member_permissions: String(MANAGE_SERVER),
    contexts: [0], // Only in servers.
    integration_types: [0],
    options: [
      {
        type: 3,
        name: "message",
        description: "Which message",
        required: true,
        choices: POSTS.map((post) => ({
          name: post[0].toUpperCase() + post.slice(1),
          value: post,
        })),
      },
    ],
  },
  {
    name: "episodes",
    description: "Announce new episodes in this channel",
    default_member_permissions: String(MANAGE_SERVER),
    contexts: [0],
    integration_types: [0],
    options: [
      {
        type: 1,
        name: "start",
        description: "Announce new episodes in this channel from now on",
      },
      { type: 1, name: "stop", description: "Stop announcing new episodes" },
      {
        type: 1,
        name: "test",
        description: "Post the latest episode here as a test",
      },
    ],
  },
];
