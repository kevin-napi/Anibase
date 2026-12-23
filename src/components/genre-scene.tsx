import type { ReactNode } from "react";
import type { Tint } from "@/lib/browse";

const FAR = "var(--view-far)";
const NEAR = "var(--view-near)";
const LIGHT = "var(--view-light)";

const far = (d: string) => <path d={d} fill={FAR} />;
const near = (d: string) => <path d={d} fill={NEAR} />;
const light = (d: string, opacity?: number) => (
  <path d={d} fill={LIGHT} opacity={opacity} />
);
const line = (d: string, width: number, color = NEAR) => (
  <path d={d} fill="none" stroke={color} strokeWidth={width} />
);

// The canvas is 160 by 66. From about 90 the character covers it, and flat
// tickets cut off some of the right.
const SCENES: Record<Tint, ReactNode> = {
  // A city wall with a hole in it, and the blow that made it.
  action: (
    <>
      {far("M0 66V44l12-8 10 6 14-18 16 16 14-8 20 14h74v20z")}
      {near(
        "M0 66V32h7v-6h8v6h8v-6h8v6h7l5 9-6 7 8 7-4 11zM64 66l5-9-5-8 8-6-3-11h9v-6h8v6h8v-6h8v6h58v34z",
      )}
      {light("M12 58Q56 40 88 4 66 48 12 58z")}
    </>
  ),
  // An island with a boat on its way.
  adventure: (
    <>
      <circle cx="26" cy="14" r="8" fill={LIGHT} />
      {far("M0 44h160v22H0z")}
      {near(
        "M46 47q18-18 42 0zM65 40q-1-16 4-24l3 1q-4 10-2 23zM70 18q-11-5-16 4 8-3 15-2-7 2-8 9 6-6 11-7 5 3 5 9 4-7-2-10 7-1 12 4-3-10-17-7z",
      )}
      {light("M12 48h24l-5 7H17zM23 46V26l12 20zM21 46V32l-7 14z")}
      {line("M40 56h18M66 60h22M6 62h14", 1.5, LIGHT)}
    </>
  ),
  // The circus is in town.
  comedy: (
    <>
      {far("M0 66V50q40-10 80-2t80-4v22z")}
      {near("M18 66V42Q42 34 50 12 58 34 82 42v24z")}
      {light(
        "M32 66V38q12-8 18-26-4 18-6 28v26zM68 66V38Q56 30 50 12q4 18 6 28v26z",
      )}
      {near("M49 12V2l12 4-10 4v2z")}
      {line("M0 10q22 12 44 6M58 14q20 6 40-8", 1.2)}
      {light("M8 13l6 2-4 6zM24 17l6 0-3 6zM70 16l6-1-2 6zM84 13l5-3 0 7z")}
    </>
  ),
  // A street lamp in the rain, and an umbrella someone left.
  drama: (
    <>
      {far("M0 66V52h22V38h18v14h26V32h20v20h74v14z")}
      {line(
        "M8 6L4 18M26 2l-4 12M48 20l-4 12M66 4l-4 12M84 16l-4 12M14 30l-4 12M90 38l-4 12M36 40l-3 9M74 34l-3 9",
        1.5,
        LIGHT,
      )}
      {near("M27 66V22h3v44zM22 66h13v-3H22zM21 22l3-10h9l3 10z")}
      {light("M24 20l2-6h5l2 6z")}
      {near("M50 58q2-16 18-16t18 16q-4-4-9 0-4-4-9 0-5-4-9 0-5-4-9 0z")}
      {line("M68 42v18q0 4-4 4", 2)}
    </>
  ),
  // A castle in the hills.
  fantasy: (
    <>
      {far("M0 66V50q28-22 62-8t98-6v30z")}
      {near(
        "M26 58V28l-2 0 7-12 7 12h-2v8h6v-4h5v4h6v-4h5v4h6V20h-2l8-14 8 14h-2v38z",
      )}
      {near("M0 66v-6q40-12 80-4t80-2v12z")}
      {light("M30 16V8l9 3zM70 6V-2l9 3z")}
      {light("M47 58V48q4-5 8 0v10zM30 34h3v5h-3zM69 28h3v5h-3z")}
    </>
  ),
  // Nobody has lived here for years. Still, there's light.
  horror: (
    <>
      <circle cx="68" cy="20" r="14" fill={LIGHT} opacity=".85" />
      {far("M0 66V54q40-8 80-2t80-2v16z")}
      {near(
        "M30 66V38l-4 1 16-19 3 4V12l6-1v18l9 9-4 1 2 27zM8 66q4-20 0-32l-7-8M0 66z",
      )}
      {line("M10 66V40M10 50L2 38M10 46l8-14M10 40L6 26M15 36l7-3", 2)}
      {light("M36 42l6-1v7h-6zM47 41l6-1 1 7h-6zM41 66V55l7-1v12z")}
      {near("M72 14q4-4 6 0 2-4 6 0-4 0-6 4-2-4-6-4z")}
    </>
  ),
  // The moon and the stars, all within reach.
  "mahou-shoujo": (
    <>
      {far(
        "M0 66V54a12 12 0 0 1 20-6 15 15 0 0 1 28-4 13 13 0 0 1 23 4 13 13 0 0 1 22 2h67v16z",
      )}
      {light("M46 4a19 19 0 1 0 12 30A17 17 0 0 1 46 4z")}
      {near(
        "M22 62l24-24 3 3-24 24zM50 24l4 8 9 1-6 6 1 9-8-4-8 4 1-9-6-6 9-1z",
      )}
      {light(
        "M14 8l2 5 5 2-5 2-2 5-2-5-5-2 5-2zM76 10l2 4 4 2-4 2-2 4-2-4-4-2 4-2zM80 36l1 3 3 1-3 1-1 3-1-3-3-1 3-1z",
      )}
    </>
  ),
  // Something tall stands behind the houses.
  mecha: (
    <>
      {far(
        "M40 10L26 0l10 14 1 10h-3l-2 5H14l-6 10v27h84V39l-6-10H68l-2-5h-3l1-10L74 0 60 10z",
      )}
      {near("M50 4l3 6h-6zM42 16h7l1 3h-7zM51 16h7l-1 3h-7z")}
      {light("M42 35h16l-3 9H45z")}
      {near("M0 66V50h12v-6h14v12h10V46h10v8h14v-6h12v8h10V42h14v10h64v14z")}
      {light(
        "M4 54h3v3H4zM17 49h3v3h-3zM40 51h3v3h-3zM65 53h3v3h-3zM88 48h3v3h-3z",
      )}
    </>
  ),
  // A skyline that moves to the beat.
  music: (
    <>
      {light("M20 0L0 60V0zM44 0L22 66h34zM80 0L70 66h30z", 0.4)}
      {far(
        "M2 66V44h9v22zM14 66V34h9v32zM26 66V46h9v20zM38 66V28h9v38zM50 66V40h9v26zM62 66V30h9v36zM74 66V44h9v22zM86 66V36h9v30zM98 66V46h9v20z",
      )}
      {near(
        "M2 66V56h9v10zM14 66V48h9v18zM26 66V56h9v10zM38 66V44h9v22zM50 66V52h9v14zM62 66V46h9v20zM74 66V55h9v11zM86 66V50h9v16zM98 66V56h62v10z",
      )}
      {near("M38 24a5 4 0 1 1-3-4V5l17-3v18a5 4 0 1 1-3-4V8l-11 2z")}
    </>
  ),
  // A clock tower in the fog.
  mystery: (
    <>
      {far("M0 66V46h16V36h16v12h36V34h18v14h74v18z")}
      {near("M40 66V26h-2v-3h3l9-19 9 19h3v3h-2v40z")}
      <circle cx="50" cy="34" r="6.500" fill={LIGHT} />
      {line("M50 30v4l3 2", 1.5)}
      {near("M16 66V44h2v22zM13 44l2-6h4l2 6z")}
      {light("M0 54q20-8 44-1t50-2 66 1v8q-40-6-70-1T44 59 0 61z", 0.7)}
    </>
  ),
  // Stairs up to a door with nothing around it.
  psychological: (
    <>
      {far("M0 0h26v6H14v6H0zM160 66H22v-7h14v-7h14v-7h14v-7h14v-7h82z")}
      {near("M4 66v-7h14v-7h14v-7h14v-7h14v-7h22v5H65v7H51v7H37v7H23v7z")}
      {near("M61 31V6h17v25z")}
      {light("M64 31V9h11v22z")}
      {near("M64 31V9l7 3v22z")}
      {line("M18 22a7 7 0 1 1 7 7 11 11 0 1 1 11-11", 2.2, LIGHT)}
    </>
  ),
  // The last round on the big wheel.
  romance: (
    <>
      {far("M0 66V56q40-8 80-2t80-2v14z")}
      {line("M48 32L34 66M48 32l14 34", 3)}
      <circle
        cx="48"
        cy="32"
        r="24"
        fill="none"
        stroke={NEAR}
        strokeWidth="2.500"
      />
      {line("M24 32h48M48 8v48M31 15l34 34M65 15L31 49", 1.5)}
      <g fill={LIGHT}>
        {[
          [48, 8],
          [72, 32],
          [48, 56],
          [24, 32],
          [31, 15],
          [65, 15],
          [31, 49],
          [65, 49],
        ].map(([x, y]) => (
          <circle key={`${x} ${y}`} cx={x} cy={y} r="4" />
        ))}
      </g>
      {light(
        "M12 24q-8-6-5-10 3-3 5 1 2-4 5-1 3 4-5 10zM86 18q-6-5-4-8 2-2 4 1 2-3 4-1 2 3-4 8z",
      )}
    </>
  ),
  // A colony under glass.
  "sci-fi": (
    <>
      <circle cx="62" cy="20" r="12" fill={FAR} />
      <ellipse
        cx="62"
        cy="20"
        rx="22"
        ry="5"
        fill="none"
        stroke={LIGHT}
        strokeWidth="2"
        transform="rotate(-16 62 20)"
      />
      {far("M0 66V56q40-6 160-2v12z")}
      {near("M12 60a20 20 0 0 1 40 0zM54 60a12 12 0 0 1 24 0zM0 59h160v7H0z")}
      {light(
        "M19 57a13 13 0 0 1 10-10l1 3a10 10 0 0 0-8 7zM60 57a7 7 0 0 1 5-5v3q-2 0-3 2z",
      )}
      {near("M20 28q0-12 5-18 5 6 5 18l4 6h-6v-3h-6v3h-6z")}
      {light("M23 35h4l-2 9zM25 16a2 2 0 1 1 0 4 2 2 0 0 1 0-4z")}
      {light("M8 8h2v2H8zM42 6h2v2h-2zM88 38h2v2h-2zM6 34h2v2H6z")}
    </>
  ),
  // Laundry on a sunny day.
  "slice-of-life": (
    <>
      <circle cx="78" cy="14" r="8" fill={LIGHT} />
      {far("M0 66V52q14-8 26 0 12-12 30 0 14-8 30 0h74v14z")}
      {near("M6 40l22-18 22 18h-4v26H10V40zM36 24v-6h5v10z")}
      {light("M16 44h9v8h-9zM31 44h9v8h-9zM24 66V56h8v10z")}
      {near("M54 66V32h2v34zM98 66V32h2v34z")}
      {line("M55 34q22 7 44 0", 1)}
      {light("M60 36h9v13h-9zM73 37h7l3 3-2 2v9h-7v-9l-3-2z")}
      {near("M0 63h160v3H0z")}
    </>
  ),
  // The lights are on and the ball is in the air.
  sports: (
    <>
      {light("M10 8L0 50h34zM88 8L62 50h40z", 0.4)}
      {far("M0 66V46q48-14 100 0h60v20z")}
      {near("M9 66V14h3v52zM87 66V14h3v52zM3 4h15v11H3zM81 4h15v11H81z")}
      {light(
        "M5 6h3v3H5zM9 6h3v3H9zM13 6h3v3h-3zM5 10h3v3H5zM9 10h3v3H9zM13 10h3v3h-3zM83 6h3v3h-3zM87 6h3v3h-3zM91 6h3v3h-3zM83 10h3v3h-3zM87 10h3v3h-3zM91 10h3v3h-3z",
      )}
      {near("M0 58h160v8H0z")}
      <path
        d="M22 54Q34 16 52 20"
        fill="none"
        stroke={LIGHT}
        strokeWidth="1.500"
        strokeDasharray="3 3"
      />
      <circle cx="58" cy="23" r="7" fill={LIGHT} />
      {line("M52 20q7 2 7 10M57 16q0 7 8 8", 1.2)}
    </>
  ),
  // A gate, and lights that nobody lit.
  supernatural: (
    <>
      {far("M0 66V48q22-16 46-4t50-6 64 6v22z")}
      {near(
        "M14 8q34 7 68 0v7l-3 0H17l-3 0zM21 22h54v5H21zM45 14h6v9h-6zM27 14h6v52h-6zM63 14h6v52h-6z",
      )}
      {near("M0 62h160v4H0z")}
      {light(
        "M48 50q-7-5 0-14 7 9 0 14zM12 44q-5-4 0-10 5 6 0 10zM84 48q-5-4 0-10 5 6 0 10zM40 62h16v-3H40z",
      )}
    </>
  ),
  // Someone up there is looking for someone down here.
  thriller: (
    <>
      {light("M66 14L20 66h34zM66 14l4 52h26z", 0.45)}
      {far("M0 66V38h14V26h14v16h16V30h12v16h24V34h12v14h68v18z")}
      {near("M0 66V52h10v-8h12v14h12V46h14v12h16V50h10v10h14V48h12v8h60v10z")}
      {near(
        "M56 10q0-6 9-6 7 0 8 5l14 1v-4h2v8h-2l-14 0q-2 3-8 3-9 0-9-7zM54 1h24v1.500H54zM65 1h2v4h-2zM58 19h16v1.500H58z",
      )}
      {light("M14 48h3v3h-3zM40 50h3v3h-3zM68 54h3v3h-3zM90 52h3v3h-3z")}
    </>
  ),
};

/** The place a genre ticket takes you to, cut from paper like the town. */
export function GenreScene({ tint }: { tint: Tint }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 160 66"
      preserveAspectRatio="xMinYMax slice"
      className="absolute inset-x-0 top-0 h-[70%] w-full bg-(--view-sky)"
    >
      {SCENES[tint]}
    </svg>
  );
}
