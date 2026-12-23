import { after } from "next/server";
import { deleteEpisodeChannel, saveEpisodeChannel } from "@/lib/discord-data";
import { answer, isFromDiscord, type Interaction } from "@/lib/discord";

/** Where Discord tells us what people press and type: see lib/shasho.ts. */
export async function POST(request: Request) {
  const { DISCORD_BOT_PUBLIC_KEY, DISCORD_BOT_TOKEN } = process.env;
  if (!DISCORD_BOT_PUBLIC_KEY || !DISCORD_BOT_TOKEN) {
    return new Response("Shasho is not set up", { status: 503 });
  }
  const body = await request.text();
  if (!isFromDiscord(DISCORD_BOT_PUBLIC_KEY, request.headers, body)) {
    return new Response("Not signed by Discord", { status: 401 });
  }

  const interaction: Interaction = JSON.parse(body);
  const { body: reply, later } = answer(interaction, {
    site: new URL(request.url).origin,
    botToken: DISCORD_BOT_TOKEN,
    channels: { save: saveEpisodeChannel, remove: deleteEpisodeChannel },
  });
  if (later) {
    after(() =>
      later().catch((error) => console.error("Shasho got stuck", error)),
    );
  }
  return Response.json(reply);
}
