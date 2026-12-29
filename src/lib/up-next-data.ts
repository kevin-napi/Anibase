import "server-only";
import { getMediaByIds, MAX_IDS } from "./anilist";
import { getCurrentUser } from "./auth";
import { getDb } from "@/db";
import { inTime } from "./in-time";
import { getListPage } from "./list-data";
import { upNext, type UpNextItem } from "./up-next";

/** What the visitor can watch next. Empty if that's nothing, or loads slowly. */
export async function loadUpNext(now: Date): Promise<UpNextItem[]> {
  const load = async () => {
    const user = getDb() && (await getCurrentUser());
    if (!user) return [];
    // The same request as the first page of their list, so it's often kept.
    const rows = await getListPage(
      user.id,
      { kind: "anime", status: "watching", sort: "updated", page: 1 },
      MAX_IDS,
    );
    const anime = await getMediaByIds(rows.map(({ mediaId }) => mediaId));
    return upNext(rows, anime, now.getTime());
  };
  return (await inTime(load, 2_000)) ?? [];
}
