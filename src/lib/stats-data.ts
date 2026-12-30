import "server-only";
import { getStatsMedia } from "./anilist";
import { getStarted } from "./list-data";
import { orNull } from "./list-load";
import { makeStats, type Stats } from "./stats";
import type { MediaKind } from "./types";

/** What someone's own list says. The stats are null when AniList isn't responding. */
export async function loadStats(
  userId: string,
  kind: MediaKind,
): Promise<{ isEmpty: boolean; stats: Stats | null }> {
  const rows = await getStarted(userId, kind);
  const media = await orNull(
    getStatsMedia(
      kind,
      rows.map((row) => row.mediaId),
    ),
  );
  return {
    isEmpty: rows.length === 0,
    stats: media && makeStats(kind, rows, media),
  };
}
