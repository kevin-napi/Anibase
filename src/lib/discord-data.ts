import "server-only";
import { and, eq, inArray, lt, or, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { announcedEpisode, episodeChannel, episodeTopic } from "@/db/schema";

function requireDb() {
  const db = getDb();
  if (!db) throw new Error("DATABASE_URL is not set");
  return db;
}

export type EpisodeChannel = typeof episodeChannel.$inferSelect;
type Episode = { id: number; episode: number };

/** Announces new episodes in this channel from now on, and in no other. */
export async function saveEpisodeChannel(
  guildId: string,
  channelId: string,
  roleId: string,
) {
  const place = { channelId, roleId, since: new Date() };
  await requireDb()
    .insert(episodeChannel)
    .values({ guildId, ...place })
    .onConflictDoUpdate({ target: episodeChannel.guildId, set: place });
}

/** Returns false if there was none, or if it's not this channel (anymore). */
export async function deleteEpisodeChannel(
  guildId: string,
  channelId?: string,
): Promise<boolean> {
  const rows = await requireDb()
    .delete(episodeChannel)
    .where(
      and(
        eq(episodeChannel.guildId, guildId),
        channelId ? eq(episodeChannel.channelId, channelId) : undefined,
      ),
    )
    .returning({ guildId: episodeChannel.guildId });
  return rows.length > 0;
}

export const getEpisodeChannels = (): Promise<EpisodeChannel[]> =>
  requireDb().select().from(episodeChannel);

/** What was announced lately, each as "server anime episode". */
export async function getAnnounced(): Promise<Set<string>> {
  const rows = await requireDb().select().from(announcedEpisode);
  return new Set(
    rows.map((row) => `${row.guildId} ${row.mediaId} ${row.episode}`),
  );
}

/**
 * Notes that these are being announced, and returns the ones that weren't yet.
 * Of several servers of ours doing this at once, only one gets each episode.
 */
export async function claimEpisodes<T extends Episode>(
  guildId: string,
  episodes: T[],
): Promise<T[]> {
  if (episodes.length === 0) return [];
  const rows = await requireDb()
    .insert(announcedEpisode)
    .values(
      episodes.map(({ id, episode }) => ({ guildId, mediaId: id, episode })),
    )
    .onConflictDoNothing()
    .returning();
  const claimed = new Set(rows.map((row) => `${row.mediaId} ${row.episode}`));
  // AniList can list an episode twice; delete says whether it was still there.
  return episodes.filter((it) => claimed.delete(`${it.id} ${it.episode}`));
}

/** Lets episodes be announced after all, when Discord didn't take them. */
export async function releaseEpisodes(guildId: string, episodes: Episode[]) {
  await requireDb()
    .delete(announcedEpisode)
    .where(
      and(
        eq(announcedEpisode.guildId, guildId),
        or(
          ...episodes.map(({ id, episode }) =>
            and(
              eq(announcedEpisode.mediaId, id),
              eq(announcedEpisode.episode, episode),
            ),
          ),
        ),
      ),
    );
}

export async function forgetOldEpisodes() {
  await requireDb()
    .delete(announcedEpisode)
    .where(lt(announcedEpisode.announcedAt, sql`now() - interval '7 days'`));
}

/** The forum topics about episodes, keyed by "anime episode". */
export async function getEpisodeTopics(
  episodes: Episode[],
): Promise<Map<string, number>> {
  const ids = episodes.map(({ id }) => id);
  const rows = await requireDb()
    .select()
    .from(episodeTopic)
    .where(inArray(episodeTopic.mediaId, ids));
  return new Map(
    rows.map((row) => [`${row.mediaId} ${row.episode}`, row.topicId]),
  );
}
