import "server-only";
import { unstable_rethrow } from "next/navigation";
import { getSchedule } from "./anilist";
import { dueEpisodes, recentRange } from "./episodes";
import { insertEpisodeTopics } from "./forum-data";

const CHECK_EVERY = 5 * 60_000;
let checkedAt = 0;
let lastCheck = Promise.resolve();

/**
 * Opens topics for episodes that came out. Visits to the forum call this, so
 * nothing has to run on a schedule. Pages work without it, so it never fails.
 */
export function openEpisodeTopics(): Promise<void> {
  const now = new Date();
  if (now.getTime() - checkedAt >= CHECK_EVERY) {
    checkedAt = now.getTime();
    lastCheck = check(now);
  }
  // Someone else's check may still be running; the topics come with it.
  return lastCheck;
}

async function check(now: Date) {
  try {
    const { from, to } = recentRange(now);
    await insertEpisodeTopics(dueEpisodes(await getSchedule(from, to), now));
  } catch (error) {
    unstable_rethrow(error);
    console.error("Could not open episode topics", error);
  }
}
