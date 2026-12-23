import { getDb } from "@/db";
import { getFreshSchedule, getSchedule } from "@/lib/anilist";
import { addMissingCommands, announceEpisodes } from "@/lib/timetable";

const MIN_WAIT = 60_000;
let ranAt = 0;
let knowsCommands = false;

/**
 * Makes Shasho announce what's new. .github/workflows/timetable.yml calls this
 * every few minutes. Anyone may: each episode is only announced once.
 */
export async function POST() {
  const { DISCORD_BOT_TOKEN: token, BETTER_AUTH_URL: site } = process.env;
  if (!token || !site || !getDb()) {
    return new Response("Shasho is not set up", { status: 503 });
  }
  const now = Date.now();
  if (now - ranAt < MIN_WAIT) {
    return new Response("Just did that", { status: 429 });
  }
  ranAt = now;
  try {
    if (!knowsCommands) {
      await addMissingCommands(token).then(
        () => (knowsCommands = true),
        (error) => console.error("Could not add Shasho's commands", error),
      );
    }
    return Response.json({
      announced: await announceEpisodes({
        site,
        botToken: token,
        getSchedule,
        getFreshSchedule,
      }),
    });
  } catch (error) {
    console.error("Shasho could not announce what's new", error);
    return new Response("Something went wrong", { status: 500 });
  }
}
