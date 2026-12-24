/*
 * What the site wears on holidays: see lib/holiday.ts. All of it is decoration
 * that is only there while <html> has data-holiday. What hangs below the header
 * and what falls, other than lights and snow, is in globals.css.
 */

// Along one stretch of wire, 250 wide.
const BULBS = ["#e5484d", "#ffd44f", "#3fae6a", "#ffffff", "#f59e42"].map(
  (color, i) => {
    const x = 25 + i * 50;
    const along = x / 250;
    return { color, x, y: 2 + 68 * along * (1 - along) };
  },
);

/** Hangs below the header. */
export function Lights() {
  return (
    <>
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-full -mt-1 hidden h-10 bg-(image:--garland) bg-size-[165px] holiday:block"
      />
      <svg
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-full -mt-1 hidden h-9 w-full xmas:block"
      >
        <defs>
          <pattern
            id="lights"
            width="250"
            height="36"
            patternUnits="userSpaceOnUse"
          >
            <path
              d="M0 2q125 34 250 0"
              fill="none"
              className="stroke-ink dark:stroke-muted"
              strokeWidth="2"
            />
            {BULBS.map(({ color, x, y }) => (
              <g key={color} transform={`translate(${x} ${y.toFixed(1)})`}>
                <path d="M-3-2h6v5h-6z" className="fill-ink dark:fill-muted" />
                <path
                  d="M0 16q-8-6-4-13h8q4 7-4 13z"
                  fill={color}
                  stroke="#0f2f47"
                  strokeWidth="1.2"
                />
              </g>
            ))}
          </pattern>
        </defs>
        <rect width="100%" height="36" fill="url(#lights)" />
      </svg>
    </>
  );
}

/** Falls behind its parent, near and far. */
export function Snow() {
  return (
    <div
      aria-hidden
      className="absolute inset-0 -z-10 hidden overflow-hidden holiday:block"
    >
      <div className="snow snow-far" />
      <div className="snow" />
    </div>
  );
}

/** On top of a scrap of paper. */
export function SnowCap() {
  return (
    <svg
      viewBox="0 0 100 32"
      preserveAspectRatio="none"
      aria-hidden
      className="absolute -inset-x-[2%] -top-[9%] hidden h-[34%] w-[104%] xmas:block"
    >
      <path
        d="M2 15Q-1 3 14 5 30-1 50 4 72-1 88 5q14 0 11 11-4 9-11 1-6-5-12 4-6 9-12-3-11-6-20 1-8 9-14-2-9-5-16 1-9 6-12-3z"
        fill="#fff"
        stroke="#b9ddf0"
        strokeWidth="2"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

const BAUBLES = [
  [-12, -128, "#e5484d"],
  [14, -112, "#ffd44f"],
  [-24, -88, "#ffd44f"],
  [6, -92, "#6fcbf6"],
  [30, -80, "#e5484d"],
  [-40, -36, "#e5484d"],
  [-14, -52, "#6fcbf6"],
  [14, -44, "#ffd44f"],
  [42, -32, "#6fcbf6"],
] as const;

/** Stands behind the rooftops. */
export function Tree() {
  return (
    <g className="hidden xmas:block">
      <g transform="translate(700 210)">
        <path
          d="M0-170l34 52H18l32 46H28l36 54H-64l36-54h-22l32-46h-16z"
          fill="#2f8a57"
        />
        <path
          d="M0-170l15 23q-7 6-15 0-8 6-15 0zM34-118l-10 0-8-12zM-34-118l10 0 8-12zM50-72l-14 0-10-15zM-50-72l14 0 10-15z"
          fill="#fff"
        />
        <path
          d="M0-192l5.500 13 14 1-11 9 3.500 14L0-163l-12 8 3.500-14-11-9 14-1z"
          fill="#ffd44f"
        />
        {BAUBLES.map(([x, y, color]) => (
          <circle key={`${x} ${y}`} cx={x} cy={y} r="5" fill={color} />
        ))}
      </g>
    </g>
  );
}

/** Shasho's, instead of her cap. */
export function SantaHat() {
  return (
    <>
      <path
        d="M46 62Q42 20 88 8q58-10 78 40 8 18 6 36l-12-2-6-12z"
        fill="#d93a40"
      />
      <path
        d="M118 10q40 10 40 52"
        fill="none"
        stroke="#a92a30"
        strokeLinecap="round"
        strokeWidth="4"
      />
      <g fill="#fff" stroke="#b9ddf0" strokeWidth="2.5">
        <path d="M44 56q56-17 112 0 10 3 9 13t-13 9q-52-14-104 0-12 1-13-9t9-13z" />
        <circle cx="167" cy="90" r="13" />
      </g>
    </>
  );
}

/** Shasho's on Halloween, instead of her cap. */
export function WitchHat() {
  return (
    <>
      <path
        d="M52 60Q62 32 88 16q24-12 50-2 14 7 8 18-8-9-18-8 14 14 22 36z"
        fill="#4b2d73"
      />
      <path d="M52 62q48-15 98 0l-5-13q-44-11-87 0z" fill="#f08a2c" />
      <path
        d="M22 70q78-34 156 0-6 12-20 8-58-16-116 0-14 4-20-8z"
        fill="#35205a"
      />
    </>
  );
}

/** What Shasho pins to her cap on the other holidays. */
export function CapExtras() {
  return (
    <>
      <g className="hidden sakura:block" transform="translate(151 50)">
        {[0, 72, 144, 216, 288].map((a) => (
          <ellipse
            key={a}
            transform={`rotate(${a}) translate(0 -10)`}
            rx="8"
            ry="10"
            fill="#ffb7d0"
            stroke="#c96a92"
            strokeWidth="1.500"
          />
        ))}
        <circle r="5" fill="#ffd44f" />
      </g>
      <path
        className="hidden valentine:block"
        transform="translate(151 46) scale(.62)"
        d="M0-10C-8-30-38-24-30 4-24 20 0 38 0 38S24 20 30 4C38-24 8-30 0-10z"
        fill="#e5484d"
        stroke="#fff"
        strokeWidth="5"
      />
      <path
        className="hidden tanabata:block"
        transform="translate(152 50) scale(1.700)"
        d="M0-11l3.300 7.200 7.900.8-6 5.200L7 10 0 5.900-7 10l1.800-7.800-6-5.200 7.900-.8z"
        fill="#ffd44f"
        stroke="#fff"
        strokeWidth="1.500"
      />
      <g className="hidden newyear:block" transform="translate(152 48)">
        <circle r="15" fill="#fff" stroke="#d93a40" strokeWidth="4" />
        <circle r="6" fill="#d93a40" />
        <path d="M-5 16l-5 18 8-4 4 7 3-20z" fill="#ffd44f" />
      </g>
    </>
  );
}
