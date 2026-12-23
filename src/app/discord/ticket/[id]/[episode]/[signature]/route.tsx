import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { readableAccent } from "@/lib/accent";
import { getAnime } from "@/lib/anilist";
import { displayTitle, parseId } from "@/lib/format";
import { isSigned } from "@/lib/ticket-picture";

// Discord shows it at about half this size.
const SIZE = { width: 1206, height: 344 };
// The light colors from globals.css: this ends up on Discord, not on our pages.
const PAGE = "#e4f4fd";
const INK = "#0f2f47";
const MUTED = "#456579";
const ACCENT = "#6fcbf6";
const NOTCH = 32;

const font = (file: string) =>
  readFile(join(process.cwd(), "src/assets", file));

type Props = {
  params: Promise<{ id: string; episode: string; signature: string }>;
};

/** The ticket on Shasho's announcement of a new episode. */
export async function GET(request: Request, { params }: Props) {
  const { id: idText, episode: episodeText, signature } = await params;
  const id = parseId(idText);
  const episode = parseId(episodeText);
  const secret = process.env.DISCORD_BOT_TOKEN;
  if (
    !id ||
    !episode ||
    !secret ||
    !isSigned(id, episode, signature, secret) ||
    new URL(request.url).search // Would get around the cache.
  ) {
    return new Response("Not found", { status: 404 });
  }
  let anime;
  try {
    anime = await getAnime(id);
  } catch (error) {
    console.error("Could not draw a ticket", error);
    return new Response("Try again later", { status: 503 });
  }
  if (!anime) return new Response("Not found", { status: 404 });

  const { extraLarge, color } = anime.coverImage;
  const title = displayTitle(anime.title);
  const notch = {
    position: "absolute" as const,
    left: 930 - NOTCH / 2,
    width: NOTCH,
    height: NOTCH,
    borderRadius: NOTCH,
    background: PAGE,
  };
  const [heading, body] = await Promise.all([
    font("bricolage-grotesque-800.ttf"),
    font("figtree-500.ttf"),
  ]);
  return new ImageResponse(
    <div
      style={{
        display: "flex",
        width: "100%",
        height: "100%",
        padding: 30,
        background: PAGE,
        color: INK,
        fontFamily: "Figtree",
        fontSize: 28,
      }}
    >
      <div
        style={{
          display: "flex",
          width: 900,
          background: "#fff",
          borderRadius: "18px 0 0 18px",
          overflow: "hidden",
        }}
      >
        <div
          style={{
            position: "relative",
            display: "flex",
            width: 236,
            height: 284,
            background: color ?? ACCENT,
          }}
        >
          {extraLarge && (
            // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text
            <img
              src={extraLarge}
              width={236}
              height={284}
              style={{ objectFit: "cover" }}
            />
          )}
          {/* Cuts the picture's edge at an angle. */}
          <svg
            width={38}
            height={284}
            viewBox="0 0 38 284"
            style={{ position: "absolute", left: 198, top: 0 }}
          >
            <path d="M38 0v284H0z" fill="#fff" />
          </svg>
        </div>
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            justifyContent: "center",
            width: 640,
            paddingLeft: 16,
          }}
        >
          <div style={{ color: MUTED }}>Just aired</div>
          <div
            style={{
              display: "block",
              fontFamily: "Bricolage",
              fontSize: title.length > 50 ? 36 : 44,
              lineHeight: 1.14,
              margin: "8px 0 14px",
              lineClamp: 3,
            }}
          >
            {title}
          </div>
          <div style={{ color: MUTED }}>
            Talk about it and rate it on Anibase
          </div>
        </div>
      </div>
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          width: 246,
          background: readableAccent(color) ?? ACCENT,
          borderLeft: "4px dashed rgba(15, 47, 71, 0.35)",
          borderRadius: "0 18px 18px 0",
        }}
      >
        <div>{episode === anime.episodes ? "Finale" : "Episode"}</div>
        <div
          style={{
            fontFamily: "Bricolage",
            fontSize: episode > 999 ? 64 : 80,
            lineHeight: 1.1,
          }}
        >
          {String(episode)}
        </div>
        <div>out now</div>
      </div>
      <div style={{ ...notch, top: 30 - NOTCH / 2 }} />
      <div style={{ ...notch, bottom: 30 - NOTCH / 2 }} />
    </div>,
    {
      ...SIZE,
      fonts: [
        { name: "Figtree", data: body, weight: 500 },
        { name: "Bricolage", data: heading, weight: 800 },
      ],
      headers: { "Cache-Control": "public, max-age=86400, s-maxage=86400" },
    },
  );
}
