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
import { ticketPath } from "./ticket-picture";
import type { Airing } from "./types";

/** Later than this, it's no longer news. In milliseconds. */
const MAX_AGE = 12 * 3_600_000;

type LoadSchedule = (from: number, to: number) => Promise<Airing[]>;
type Options = {
  site: string;
  botToken: string;
  getSchedule: LoadSchedule;
  /** The same, straight from AniList. */
  getFreshSchedule: LoadSchedule;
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
  const seconds = Math.floor(now.getTime() / 1000);
  const airings = freshEpisodes(
    await getFreshSchedule(seconds - MAX_AGE / 1000, seconds + 1),
    now,
  ).filter(isNews);
  if (airings.length === 0) return 0;

  // They link to the forum, which otherwise waits for a visitor.
  await insertEpisodeTopics(airings).catch((error) =>
    console.error("Could not open topics for Shasho", error),
  );
  const topics = await getEpisodeTopics(airings);
  const episodes: NewEpisode<Airing>[] = [];
  for (const airing of airings) {
    const { id, episode } = airing;
    const picture = site + ticketPath(id, episode, botToken);
    episodes.push({
      airing,
      topicId: topics.get(`${id} ${episode}`),
      picture: (await isDrawn(picture)) ? picture : undefined,
    });
  }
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
      const status = error instanceof DiscordError ? error.status : null;
      if (status === 404 || (status === 403 && !(await isIn(guildId, api)))) {
        // The channel was deleted, or Shasho was removed from the server.
        await deleteEpisodeChannel(guildId);
        break;
      }
      if (status === 403 || status === 429 || (status && status >= 500)) {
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

/** Whether Shasho is still in a server. */
async function isIn(guildId: string, api: Api): Promise<boolean> {
  try {
    await api("GET", `/guilds/${guildId}`);
    return true;
  } catch (error) {
    const status = error instanceof DiscordError ? error.status : null;
    return status !== 403 && status !== 404;
  }
}

/** Teaches Discord new commands, so nobody has to after an update. */
export async function addMissingCommands(botToken: string) {
  const api = createApi(botToken);
  const { id } = await api<{ id: string }>("GET", "/applications/@me");
  const path = `/applications/${id}/commands`;
  const known = await api<{ name: string }[]>("GET", path);
  const names = new Set(known.map(({ name }) => name));
  if (COMMANDS.some(({ name }) => !names.has(name))) {
    await api("PUT", path, COMMANDS);
  }
}
