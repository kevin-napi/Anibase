import { getDb } from "@/db";
import { notifyAirings } from "@/lib/airing-notices";
import { getFreshSchedule, getSchedule, warmUpSearch } from "@/lib/anilist";
import { cleanUp } from "@/lib/clean-up";
import { addMissingCommands, announceEpisodes } from "@/lib/timetable";

const MIN_WAIT = 60_000;
let ranAt = 0;
let knowsCommands = false;

/**
 * Tells people on the site about anime that are about to start, and makes
 * Shasho announce new episodes on Discord. Also cleans up, and loads the titles
 * that searches look through.
 * .github/workflows/timetable.yml calls this every few minutes. Anyone may:
 * everything is only told once.
 */
export async function POST() {
  if (!getDb()) return new Response("There is no database", { status: 503 });
  const now = Date.now();
  if (now - ranAt < MIN_WAIT) {
    return new Response("Just did that", { status: 429 });
  }
  ranAt = now;
  // First, as the rest can take long.
  await cleanUp().catch((error) => console.error("Could not clean up", error));
  // One after the other, so that they share the fresh timetable. Trouble with
  // one doesn't stop the other.
  const notified = await attempt("Could not notify people", () =>
    notifyAirings({ getSchedule, getFreshSchedule }),
  );
  const announced = await attempt(
    "Shasho could not announce what's new",
    announce,
  );
  await warmUpSearch().catch((error) =>
    console.error("Could not load titles for searches", error),
  );
  if (notified === null || announced === null) {
    return new Response("Something went wrong", { status: 500 });
  }
  return Response.json({ notified, announced });
}

async function attempt(
  problem: string,
  run: () => Promise<number>,
): Promise<number | null> {
  try {
    return await run();
  } catch (error) {
    console.error(problem, error);
    return null;
  }
}

async function announce(): Promise<number> {
  const {
    DISCORD_BOT_TOKEN: token,
    BETTER_AUTH_URL: site,
    DISCORD_SERVER_ID: server,
  } = process.env;
  if (!token || !site) return 0; // Shasho is not set up.
  if (!knowsCommands) {
    await addMissingCommands(token, server || undefined).then(
      () => (knowsCommands = true),
      (error) => console.error("Could not add Shasho's commands", error),
    );
  }
  return announceEpisodes({
    site,
    botToken: token,
    getSchedule,
    getFreshSchedule,
  });
}
