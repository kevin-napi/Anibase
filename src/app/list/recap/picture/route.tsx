import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import sharp from "sharp";
import type { CSSProperties } from "react";
import { FAR_HOUSES, NEAR_HOUSES } from "@/components/scenery";
import { getCurrentUser } from "@/lib/auth";
import { getOwnProfile } from "@/lib/profile-data";
import {
  amount,
  bestMonth,
  FAVORITES,
  MONTHS,
  posterTitle,
  timeSpent,
  type Recap,
} from "@/lib/recap";
import { loadRecap, startPoster } from "@/lib/recap-data";

// It's laid out on 900 by 1125, and drawn larger so it's sharp on phones.
const SCALE = 1.6;
const px = (value: number) => value * SCALE;
const MARGIN = 26;
const SCENE = { width: 848, height: 790 };

// The light colors from globals.css: a picture has no dark mode.
const INK = "#0f2f47";
const SKY = "#97d9f8";
const TOWN = "#1f5f8a";
const ACCENT = "#6fcbf6";
const LINE = "#b9ddf0";
const SUN = "#ffd44f";

const CLOUD =
  "M14 86a20 20 0 0 1 4-39 26 26 0 0 1 34-20 36 36 0 0 1 66-9 28 28 0 0 1 42 18 24 24 0 0 1 34 18 17 17 0 0 1 10 32z";
const POLES = [130, 520, 905, 1290];
const WHEELS = [118, 172, 538, 582];
/** From the left of the scene to a window, and between two. */
const WINDOW = { left: 166, step: 134, width: 118, height: 172, top: 506 };

const font = (file: string) =>
  readFile(join(process.cwd(), "src/assets", file));

/** Where AniList keeps its pictures. Nothing else gets fetched. */
const COVERS = "https://s4.anilist.co/";

/** A cover to draw, or null: one that's missing shouldn't spoil the rest. */
async function loadCover(address: string | null): Promise<string | null> {
  if (!address?.startsWith(COVERS)) return null;
  try {
    const answer = await fetch(address, {
      signal: AbortSignal.timeout(6000),
      redirect: "error",
    });
    if (!answer.ok) return null;
    // Whatever it was, this is a picture that can be drawn, at the right size.
    const data = await sharp(await answer.arrayBuffer())
      .resize(
        Math.ceil(px(WINDOW.width - 12)),
        Math.ceil(px(WINDOW.height - 12)),
      )
      .jpeg({ quality: 90 })
      .toBuffer();
    return `data:image/jpeg;base64,${data.toString("base64")}`;
  } catch (error) {
    console.error("Could not load a cover for a recap", error);
    return null;
  }
}

/** Whose poster this server is drawing. One takes a lot of memory. */
const drawing = new Set<string>();

/** Someone's own year as a poster to keep or send. */
export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) return new Response("Sign in first", { status: 401 });
  if (drawing.has(user.id)) {
    return new Response("Still drawing the last one", { status: 503 });
  }
  drawing.add(user.id);
  try {
    return await drawFor(user, new URL(request.url).searchParams.get("year"));
  } finally {
    drawing.delete(user.id);
  }
}

async function drawFor(
  user: { id: string; name: string },
  asked: string | null,
): Promise<Response> {
  const [{ year, recap }, profile] = await Promise.all([
    loadRecap(user.id, asked),
    getOwnProfile(user.id),
  ]);
  if (!recap) return new Response("Try again later", { status: 503 });
  if (String(year) !== asked || recap.finished === 0) {
    return new Response("Not found", { status: 404 });
  }
  if (!(await startPoster(user.id))) {
    return new Response("Enough for today", { status: 429 });
  }
  try {
    const [heading, body, ...covers] = await Promise.all([
      font("bricolage-grotesque-800.ttf"),
      font("figtree-500.ttf"),
      ...recap.favorites.map(({ media }) =>
        loadCover(media.coverImage.extraLarge),
      ),
    ]);
    // Read whole, as it only fails once it's being drawn.
    const title = posterTitle(profile?.name ?? user.name);
    const picture = await new ImageResponse(
      <Poster title={title} year={year} recap={recap} covers={covers} />,
      {
        width: px(900),
        height: px(1125),
        // The default one keeps the whole server waiting while it draws. This
        // one is only for pictures we trust: AniList's, made anew above.
        renderer: "sharp",
        fonts: [
          { name: "Figtree", data: body, weight: 500 },
          { name: "Bricolage", data: heading, weight: 800 },
        ],
      },
    ).arrayBuffer();
    return new Response(picture, {
      headers: {
        "Content-Type": "image/png",
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    console.error("Could not draw a recap", error);
    return new Response("Try again later", { status: 503 });
  }
}

const display = (size: number): CSSProperties => ({
  fontFamily: "Bricolage",
  fontSize: px(size),
  lineHeight: 1.05,
});

function Poster({
  title,
  year,
  recap,
  covers,
}: {
  title: string;
  year: number;
  recap: Recap;
  covers: (string | null)[];
}) {
  const time = timeSpent(recap.minutes);
  const genre = recap.genres[0]?.name;
  const facts = [
    [amount(recap.finished), "anime finished"],
    [amount(recap.episodes), recap.episodes === 1 ? "episode" : "episodes"],
    [amount(time.value), `${time.unit} on board`],
    ...(genre ? [[genre, "most visited genre"]] : []),
  ];
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        width: "100%",
        height: "100%",
        padding: px(MARGIN),
        background: "#fff",
        color: INK,
        fontFamily: "Figtree",
        fontSize: px(17),
      }}
    >
      <div
        style={{
          position: "relative",
          display: "flex",
          width: px(SCENE.width),
          height: px(SCENE.height),
          overflow: "hidden",
          background: SKY,
        }}
      >
        <Scene />
        <div
          style={{
            position: "absolute",
            left: px(44),
            top: px(112),
            width: px(560),
            display: "block",
            lineClamp: 1,
            fontSize: px(26),
          }}
        >
          {title}
        </div>
        <div
          style={{
            ...display(236),
            position: "absolute",
            left: px(34),
            top: px(142),
            lineHeight: 1,
            letterSpacing: "-0.045em",
          }}
        >
          {String(year)}
        </div>
        {Array.from({ length: FAVORITES }, (_, i) => {
          const { left, step, width, height, top } = WINDOW;
          const cover = covers[i];
          const color = recap.favorites[i]?.media.coverImage.color;
          return (
            <div
              key={i}
              style={{
                position: "absolute",
                left: px(left + i * step),
                top: px(top),
                width: px(width),
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
              }}
            >
              <div
                style={{
                  display: "flex",
                  width: px(width),
                  height: px(height),
                  padding: px(6),
                  borderRadius: px(14),
                  background: INK,
                }}
              >
                {/* A window without a favorite just has its lights on. */}
                <div
                  style={{
                    display: "flex",
                    width: px(width - 12),
                    height: px(height - 12),
                    borderRadius: px(8),
                    overflow: "hidden",
                    background: color ?? "#ffe9a6",
                  }}
                >
                  {cover && (
                    // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text
                    <img
                      src={cover}
                      width={px(width - 12)}
                      height={px(height - 12)}
                      style={{ objectFit: "cover" }}
                    />
                  )}
                </div>
              </div>
              {recap.favorites[i] && (
                <div style={{ ...display(22), marginTop: px(25) }}>
                  {String(i + 1)}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div
        style={{
          display: "flex",
          flexDirection: "column",
          height: px(234),
          padding: `${px(28)}px ${px(40)}px 0`,
          background: TOWN,
          color: "#fff",
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between" }}>
          {facts.map(([main, label]) => (
            <div
              key={label}
              style={{
                display: "flex",
                flexDirection: "column",
                justifyContent: "flex-end",
                height: px(80),
              }}
            >
              <div style={display(main.length > 9 ? 38 : 50)}>{main}</div>
              <div style={{ marginTop: px(4) }}>{label}</div>
            </div>
          ))}
        </div>
        <Stops recap={recap} />
      </div>

      <div
        style={{
          display: "flex",
          flex: 1,
          alignItems: "center",
          justifyContent: "space-between",
          padding: `${px(18)}px ${px(6)}px 0`,
        }}
      >
        <div style={display(24)}>Anistub</div>
        <div>{bestMonth(recap) ?? ""}</div>
      </div>
    </div>
  );
}

/** The sky, the town and a train with empty windows. */
function Scene() {
  const { width, height } = SCENE;
  return (
    <svg
      width={px(width)}
      height={px(height)}
      viewBox={`0 0 ${width} ${height}`}
      style={{ position: "absolute", left: 0, top: 0 }}
    >
      <circle cx="690" cy="150" r="74" fill={SUN} />
      <g fill="#fff">
        <path d={CLOUD} transform="translate(-30 8) scale(.86)" opacity=".8" />
        <path
          d={CLOUD}
          transform="translate(618 165) scale(1.18)"
          opacity=".95"
        />
        <path d={CLOUD} transform="translate(300 24) scale(.68)" opacity=".6" />
      </g>
      <g transform="translate(-180 404)">
        <path d={FAR_HOUSES} fill="#6fbfe6" />
        <path
          d="M130 34q192 34 390 0q192 34 385 0q192 34 385 0M130 46q192 34 390 0q192 34 385 0q192 34 385 0"
          fill="none"
          stroke={TOWN}
          strokeWidth="2"
        />
        {POLES.map((x) => (
          <path
            key={x}
            d={`M${x - 3} 210V22h6v188zM${x - 24} 32h48v4h-48zM${x - 18} 44h36v4h-36z`}
            fill={TOWN}
          />
        ))}
        <path d={NEAR_HOUSES} fill={TOWN} />
        <path
          d="M382 156h12v14h-12zM408 156h12v14h-12zM884 160h13v14h-13z"
          fill={SUN}
        />
      </g>
      <path d="M0 612h848v178H0z" fill={TOWN} />
      <path d="M0 762h848v6H0z" fill={INK} />
      <g transform="translate(0 438)">
        <path d="M900 300H52q-26 0-22-28l24-196q6-48 56-48h790z" fill="#fff" />
        <path d="M900 300H52q-26 0-22-28l3-24h867z" fill={ACCENT} />
        <path d="M33 248h867v8H32z" fill={INK} />
        <path d="M70 196l12-104q3-26 28-26h34v130z" fill={INK} />
        <path d="M82 176l8-70q2-20 20-22z" fill={ACCENT} opacity=".55" />
        <circle cx="60" cy="226" r="9" fill={SUN} />
        {WHEELS.map((x) => (
          <circle key={x} cx={x} cy="305" r="19" fill={INK} />
        ))}
        {WHEELS.map((x) => (
          <circle key={x} cx={x} cy="305" r="7" fill={LINE} />
        ))}
      </g>
    </svg>
  );
}

/** A line with a stop for each month, larger the more was finished in it. */
function Stops({ recap: { months, best } }: { recap: Recap }) {
  const most = Math.max(...months);
  const isBest = (month: number) => best.length < 3 && best.includes(month);
  return (
    <div
      style={{
        position: "relative",
        display: "flex",
        marginTop: px(22),
        justifyContent: "space-between",
      }}
    >
      <div
        style={{
          position: "absolute",
          left: px(30),
          right: px(30),
          top: px(19),
          height: px(6),
          background: ACCENT,
        }}
      />
      {months.map((count, month) => {
        const size = count === 0 ? 14 : 24 + 20 * (count / most);
        return (
          <div
            key={month}
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              width: px(60),
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                height: px(44),
              }}
            >
              <div
                style={{
                  ...display(count > 99 ? 12 : 16),
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  width: px(size),
                  height: px(size),
                  borderRadius: px(size),
                  background: isBest(month) ? SUN : "#fff",
                  color: INK,
                }}
              >
                {count > 0 ? String(count) : ""}
              </div>
            </div>
            <div style={{ marginTop: px(6) }}>{MONTHS[month].slice(0, 3)}</div>
          </div>
        );
      })}
    </div>
  );
}
