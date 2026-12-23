import type { ReactNode } from "react";
import type { Season } from "@/lib/types";
import { FAR_HOUSES, NEAR_HOUSES, PowerLines } from "./scenery";

export type Scene = Season | "TBA";

// The canvas is 1440 by 210, and things may float up to 130 above it.
type Speck = { x: number; y: number; random: number };

/** Scatters things over the sky, the same way every time. */
function scatter(amount: number): Speck[] {
  let seed = 77;
  const next = () => (seed = (seed * 16_807) % 2_147_483_647) / 2_147_483_647;
  return (
    Array.from({ length: amount }, () => ({
      x: Math.round(next() * 1440),
      y: Math.round(next() * 280 - 130),
      random: next(),
    }))
      // Leaves room for the season's name.
      .filter(({ x, y }) => y >= 25 || x >= 520)
  );
}
const SNOW = scatter(90);
const LEAVES = scatter(60);

/** On phones the season's name takes up the whole sky. */
const phoneClass = ({ y }: Speck) => (y < 25 ? "max-sm:hidden" : undefined);

// Where trees stand, and how big they are.
const TREES = [
  [205, 1],
  [470, 0.8],
  [640, 1.15],
  [845, 0.85],
  [1010, 1],
  [1180, 0.8],
  [1395, 1.1],
];

const Snow = () => (
  <g fill="#fff">
    {SNOW.map((speck, i) => (
      <circle
        key={i}
        className={phoneClass(speck)}
        cx={speck.x}
        cy={speck.y}
        r={(1.6 + speck.random * 3).toFixed(1)}
      />
    ))}
  </g>
);

const Leaves = () =>
  LEAVES.map(({ random, ...speck }, i) => (
    <path
      key={i}
      className={phoneClass({ random, ...speck })}
      transform={`translate(${speck.x} ${speck.y}) rotate(${Math.round(random * 360)}) scale(${(0.7 + random * 0.6).toFixed(2)})`}
      d="M0-7q8 7 0 14q-8-7 0-14z"
      fill={`var(--scene-fall-${1 + Math.floor(random * 3)})`}
    />
  ));

const Trees = () =>
  TREES.map(([x, scale]) => (
    <g key={x} transform={`translate(${x} 204) scale(${scale})`}>
      <path className="fill-town" d="M-3 0v-40h6V0z" />
      <g fill="var(--scene-tree)">
        <circle cx="-14" cy="-46" r="17" />
        <circle cx="14" cy="-48" r="18" />
        <circle cy="-64" r="19" />
      </g>
      <g fill="var(--scene-tree-light)">
        <circle cx="-6" cy="-62" r="9" />
        <circle cx="16" cy="-52" r="7" />
      </g>
    </g>
  ));

const SunAndCloud = () => (
  <>
    <circle cx="1130" cy="-20" r="40" className="fill-sun max-sm:hidden" />
    <circle cx="860" cy="-50" r="30" className="fill-sun sm:hidden" />
    <path
      transform="translate(560 -95) scale(1.35)"
      className="fill-cloud max-sm:hidden"
      d="M14 86a20 20 0 0 1 4-39 26 26 0 0 1 34-20 36 36 0 0 1 66-9 28 28 0 0 1 42 18 24 24 0 0 1 34 18 17 17 0 0 1 10 32z"
    />
  </>
);

const Fog = () => (
  <g fill="var(--scene-fog)">
    <path opacity=".75" d="M0 150q120-26 260 0t280-4 300 6 280-8 320 6v60H0z" />
    <path opacity=".85" d="M0 178q160-22 330 0t330-2 380 2 400-4v36H0z" />
  </g>
);

type Props = { scene: Scene; children: ReactNode };

/** The town from the footer in one season, with its name in the sky. */
export function SeasonScene({ scene, children }: Props) {
  const isWinter = scene === "WINTER";
  return (
    <div
      data-scene={scene}
      className="relative h-80 overflow-hidden bg-linear-to-b from-page to-(--scene-sky) to-75% sm:h-86"
    >
      <svg
        aria-hidden
        viewBox="0 0 1440 210"
        preserveAspectRatio="xMidYMax slice"
        className="absolute bottom-3.5 left-1/2 h-52 w-full min-w-[1100px] -translate-x-1/2 overflow-visible"
      >
        <path d={FAR_HOUSES} fill="var(--scene-far)" />
        {scene === "SUMMER" && <SunAndCloud />}
        <PowerLines />
        {isWinter && <path d={NEAR_HOUSES} fill="#fff" />}
        <path
          d={NEAR_HOUSES}
          className="fill-town"
          transform={isWinter ? "translate(0 8)" : undefined}
        />
        {!isWinter && scene !== "TBA" && <Trees />}
        <path
          className="fill-sun"
          d="M382 156h12v14h-12zM408 156h12v14h-12zM884 164h13v14h-13zM1352 162h13v14h-13z"
        />
        {scene === "TBA" && <Fog />}
        {isWinter && <Snow />}
        {(scene === "SPRING" || scene === "FALL") && <Leaves />}
      </svg>
      <div className="relative mx-auto max-w-7xl px-4 pt-6 sm:px-6">
        {children}
      </div>
      <div
        aria-hidden
        className="absolute inset-x-0 bottom-0 flex h-4 items-center bg-town"
      >
        <div className="w-full border-t-2 border-dashed border-sun/80" />
      </div>
    </div>
  );
}
