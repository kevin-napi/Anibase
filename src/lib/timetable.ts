import "server-only";
import { createApi, DiscordError, type Api } from "./discord";
import {
  claimEpisodes,
  deleteEpisodeChannel,
  forgetOldEpisodes,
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
import type { Airing } from "./types";

/** Later than this, it's no longer news. In milliseconds. */
const MAX_AGE = 12 * 3_600_000;

/** Announces the episodes that came out since last time. Returns how many. */
export async function announceEpisodes(
  site: string,
  botToken: string,
  loadSchedule: (from: number, to: number) => Promise<Airing[]>,
  now = new Date(),
): Promise<number> {
  const channels = await getEpisodeChannels();
  if (channels.length === 0) return 0;
  const { from, to } = recentRange(now);
  const airings = freshEpisodes(await loadSchedule(from, to), now);
  if (airings.length === 0) return 0;

  // They link to the forum, which otherwise waits for a visitor.
  await insertEpisodeTopics(airings).catch((error) =>
    console.error("Could not open topics for Shasho", error),
  );
  const topics = await getEpisodeTopics(airings);
  const episodes = airings.map((airing) => ({
    airing,
    topicId: topics.get(`${airing.id} ${airing.episode}`),
  }));
  const api = createApi(botToken);
  let announced = 0;
  for (const channel of channels) {
    announced += await announceIn(channel, episodes, site, api);
  }
  await forgetOldEpisodes();
  return announced;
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
    } catch (error) {
      console.error(`Could not announce episodes in ${channelId}`, error);
      if (error instanceof DiscordError && error.status === 404) {
        await deleteEpisodeChannel(guildId); // Someone deleted the channel.
      } else if (error instanceof DiscordError) {
        await releaseEpisodes(
          guildId,
          left.map(({ airing }) => airing),
        );
      }
      // Without an answer it may have arrived: rather skip some than repeat.
      break;
    }
    announced += batch.length;
    left.splice(0, batch.length);
  }
  return announced;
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
