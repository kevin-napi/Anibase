import { after } from "next/server";
import { deleteEpisodeChannel, saveEpisodeChannel } from "@/lib/discord-data";
import { latestEpisode } from "@/lib/timetable";
import { answer, isFromDiscord, type Interaction } from "@/lib/discord";

/** Where Discord tells us what people press and type: see lib/shasho.ts. */
export async function POST(request: Request) {
  const { DISCORD_BOT_PUBLIC_KEY, DISCORD_BOT_TOKEN, DISCORD_SERVER_ID } =
    process.env;
  if (!DISCORD_BOT_PUBLIC_KEY || !DISCORD_BOT_TOKEN) {
    return new Response("Shasho is not set up", { status: 503 });
  }
  const body = await request.text();
  if (!isFromDiscord(DISCORD_BOT_PUBLIC_KEY, request.headers, body)) {
    return new Response("Not signed by Discord", { status: 401 });
  }

  const site = new URL(request.url).origin;
  const interaction: Interaction = JSON.parse(body);
  const { body: reply, later } = answer(interaction, {
    site,
    botToken: DISCORD_BOT_TOKEN,
    lookUp: async (kind, q) => {
      const { lookUp } = await import("@/lib/anilist");
      return lookUp(kind, q);
    },
    gifts: DISCORD_SERVER_ID
      ? { server: DISCORD_SERVER_ID, load: () => import("@/lib/gift-data") }
      : undefined,
    channels: {
      save: saveEpisodeChannel,
      remove: deleteEpisodeChannel,
      latest: async () => {
        // Hardly ever needed, so it doesn't slow down everything else.
        const { getSchedule } = await import("@/lib/anilist");
        return latestEpisode({
          site,
          botToken: DISCORD_BOT_TOKEN,
          getSchedule,
        });
      },
    },
  });
  if (later) {
    after(() =>
      later().catch((error) => console.error("Shasho got stuck", error)),
    );
  }
  return Response.json(reply);
}
