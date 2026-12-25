import "server-only";
import { createApi, DiscordError, type Api } from "./discord";
import {
  claimEpisodes,
  deleteEpisodeChannel,
  forgetOldEpisodes,
  getAnnounced,
  getEpisodeChannels,
  getEpisodeTopics,
  releaseEpisodes,
  type EpisodeChannel,
} from "./discord-data";
import { dueEpisodes, recentRange } from "./episodes";
import { insertEpisodeTopics } from "./forum-data";
import {
  COMMANDS,
  EPISODES_PER_MESSAGE,
  newEpisodes,
  type NewEpisode,
} from "./shasho";
import { GIFT_COMMAND } from "./shasho-gifts";
import { ticketPath } from "./ticket-picture";
import type { Airing } from "./types";

/** Later than this, it's no longer news. In milliseconds. */
const MAX_AGE = 12 * 3_600_000;
/** For drawing all tickets together. Later ones go without a picture. */
const MAX_DRAWING = 60_000;

type LoadSchedule = (from: number, to: number) => Promise<Airing[]>;
type Options = {
  site: string;
  botToken: string;
  getSchedule: LoadSchedule;
  /** From MAX_AGE ago until a day from now, at most minutes old. */
  getFreshSchedule: () => Promise<Airing[]>;
  now?: Date;
};

/** Announces the episodes that came out since last time. Returns how many. */
export async function announceEpisodes({
  site,
  botToken,
  getSchedule,
  getFreshSchedule,
  now = new Date(),
}: Options): Promise<number> {
  const channels = await getEpisodeChannels();
  if (channels.length === 0) return 0;
  await forgetOldEpisodes();
  const { from, to } = recentRange(now);
  const announced = await getAnnounced();
  const isNews = ({ id, episode, airingAt }: Airing) =>
    channels.some(
      ({ guildId, since }) =>
        airingAt * 1000 >= since.getTime() &&
        !announced.has(`${guildId} ${id} ${episode}`),
    );
  if (!freshEpisodes(await getSchedule(from, to), now).some(isNews)) return 0;

  // That schedule can be an hour old, and an episode may have been postponed.
  const airings = freshEpisodes(await getFreshSchedule(), now).filter(isNews);
  if (airings.length === 0) return 0;

  const episodes = await prepare(airings, site, botToken);
  const api = createApi(botToken);
  let count = 0;
  for (const channel of channels) {
    try {
      count += await announceIn(channel, episodes, site, api);
    } catch (error) {
      // Others still get theirs.
      console.error(`Could not announce in ${channel.channelId}`, error);
    }
  }
  return count;
}

/** The episode that aired last, for a test. */
export async function latestEpisode({
  site,
  botToken,
  getSchedule,
  now = new Date(),
}: Omit<Options, "getFreshSchedule">): Promise<NewEpisode | undefined> {
  const { from, to } = recentRange(now);
  const last = dueEpisodes(await getSchedule(from, to), now).at(-1);
  return last && (await prepare([last], site, botToken))[0];
}

/** Finds or makes what announcements link to and show. */
async function prepare(
  airings: Airing[],
  site: string,
  botToken: string,
): Promise<NewEpisode<Airing>[]> {
  // They link to the forum, which otherwise waits for a visitor.
  await insertEpisodeTopics(airings).catch((error) =>
    console.error("Could not open topics for Shasho", error),
  );
  const topics = await getEpisodeTopics(airings);
  const episodes: NewEpisode<Airing>[] = [];
  const deadline = Date.now() + MAX_DRAWING;
  for (const airing of airings) {
    const { id, episode } = airing;
    const picture = site + ticketPath(id, episode, botToken);
    episodes.push({
      airing,
      topicId: topics.get(`${id} ${episode}`),
      picture:
        Date.now() < deadline && (await isDrawn(picture)) ? picture : undefined,
    });
  }
  return episodes;
}

/** Draws a ticket ahead of Discord, which gives up on slow pictures. */
async function isDrawn(picture: string): Promise<boolean> {
  try {
    const signal = AbortSignal.timeout(10_000);
    const response = await fetch(picture, { cache: "no-store", signal });
    await response.arrayBuffer();
    return response.ok;
  } catch {
    return false;
  }
}

export const freshEpisodes = (airings: Airing[], now: Date): Airing[] =>
  dueEpisodes(airings, now).filter(
    ({ airingAt }) => airingAt * 1000 > now.getTime() - MAX_AGE,
  );

async function announceIn(
  { guildId, channelId, roleId, since }: EpisodeChannel,
  episodes: NewEpisode<Airing>[],
  site: string,
  api: Api,
): Promise<number> {
  const news = episodes.filter(
    ({ airing }) => airing.airingAt * 1000 >= since.getTime(),
  );
  const claimed = new Set(
    await claimEpisodes(
      guildId,
      news.map(({ airing }) => airing),
    ),
  );
  const left = news.filter(({ airing }) => claimed.has(airing));
  let announced = 0;
  while (left.length > 0) {
    const batch = left.slice(0, EPISODES_PER_MESSAGE);
    // One notification is enough, however many there are.
    const role = announced === 0 ? roleId : undefined;
    try {
      await api(
        "POST",
        `/channels/${channelId}/messages`,
        newEpisodes(site, batch, role),
      );
      announced += batch.length;
    } catch (error) {
      console.error(`Could not announce episodes in ${channelId}`, error);
      if (await isGone(error, guildId, api)) {
        await deleteEpisodeChannel(guildId, channelId);
        break;
      }
      if (error instanceof DiscordError && error.status !== 400) {
        // Next time may go better.
        await releaseEpisodes(
          guildId,
          left.map(({ airing }) => airing),
        );
        break;
      }
      // Discord won't ever take this message, or didn't answer, in which case
      // it may have arrived: rather skip some than repeat or get stuck.
    }
    left.splice(0, batch.length);
  }
  return announced;
}

// https://discord.com/developers/docs/topics/opcodes-and-status-codes
const UNKNOWN_CHANNEL = 10003;
const UNKNOWN_SERVER = 10004;
const NO_ACCESS = 50001;

/** Whether the channel was deleted, or Shasho was removed from the server. */
async function isGone(
  error: unknown,
  guildId: string,
  api: Api,
): Promise<boolean> {
  const code = error instanceof DiscordError ? error.code : null;
  if (code === UNKNOWN_CHANNEL || code === UNKNOWN_SERVER) return true;
  if (code !== NO_ACCESS) return false;
  // Or she just can't see the channel.
  return api("GET", `/guilds/${guildId}`).then(
    () => false,
    (error) =>
      error instanceof DiscordError &&
      (error.code === UNKNOWN_SERVER || error.code === NO_ACCESS),
  );
}

type Command = { name: string; options?: { name: string }[] };
const outline = ({ name, options = [] }: Command) =>
  [name, ...options.map((option) => option.name)].join(" ");

/**
 * Teaches Discord new commands, so nobody has to after an update. Our own
 * server has some that others don't.
 */
export async function addMissingCommands(botToken: string, server?: string) {
  const api = createApi(botToken);
  const { id } = await api<{ id: string }>("GET", "/applications/@me");
  const add = async (path: string, commands: Command[]) => {
    const known = await api<Command[]>("GET", path);
    const have = new Set(known.map(outline));
    if (commands.some((command) => !have.has(outline(command)))) {
      await api("PUT", path, commands);
    }
  };
  await add(`/applications/${id}/commands`, COMMANDS);
  if (server) {
    await add(`/applications/${id}/guilds/${server}/commands`, [GIFT_COMMAND]);
  }
}
