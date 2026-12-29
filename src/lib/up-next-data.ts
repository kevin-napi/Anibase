import "server-only";
import { getDb } from "@/db";
import { getUpNextMedia, MAX_IDS } from "./anilist";
import { getCurrentUser } from "./auth";
import { inTime } from "./in-time";
import { getWatching } from "./list-data";
import { upNext, type UpNextItem } from "./up-next";

/** What the visitor can watch next. Empty if that's nothing, or loads slowly. */
export async function loadUpNext(now: Date): Promise<UpNextItem[]> {
  const load = async () => {
    const user = getDb() && (await getCurrentUser());
    if (!user) return [];
    const rows = await getWatching(user.id, MAX_IDS);
    const watching = rows.filter(({ status }) => status === "watching");
    if (watching.length === 0) return [];
    const anime = await getUpNextMedia(rows.map(({ mediaId }) => mediaId));
    return upNext(watching, anime, now.getTime());
  };
  return (await inTime("what's up next", load, 1_000)) ?? [];
}
