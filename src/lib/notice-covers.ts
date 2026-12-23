import "server-only";
import { getSchedule } from "./anilist";
import { scheduleRange } from "./calendar";
import { recentRange } from "./episodes";
import type { Notice } from "./notifications";
import type { Airing } from "./types";

/** The news matters more than its pictures, if AniList is slow. */
const MAX_WAIT = 1500;

/**
 * Adds covers from the timetables that the calendar and the forum load anyway,
 * so that the bell never asks AniList about one person's anime.
 */
export async function withCovers(
  notices: Notice[],
  now: Date,
): Promise<Notice[]> {
  if (notices.every(({ kind }) => kind !== "upcoming")) return notices;
  const schedules = await Promise.race([
    Promise.all([load(recentRange(now)), load(scheduleRange(now))]),
    new Promise<[]>((resolve) => setTimeout(() => resolve([]), MAX_WAIT)),
  ]);
  const covers = new Map(
    schedules.flat().map(({ id, coverImage }) => [id, coverImage]),
  );
  return notices.map((notice) =>
    notice.kind === "upcoming"
      ? { ...notice, cover: covers.get(notice.mediaId) }
      : notice,
  );
}

const load = ({ from, to }: { from: number; to: number }): Promise<Airing[]> =>
  getSchedule(from, to).catch((error) => {
    console.error("Could not load covers for notifications", error);
    return [];
  });
