import type { ReactNode } from "react";
import { CapExtras, SantaHat, WitchHat } from "./holidays";

/** How Shasho, the conductor, feels about a page. */
export type Mood = "waving" | "worried" | "asleep";

/** Shasho down to the shoulders, to stand on the edge of something. */
export function Shasho({
  mood,
  className,
}: {
  mood: Mood;
  className?: string;
}) {
  const isAwake = mood !== "asleep";
  return (
    <svg
      viewBox={mood === "waving" ? "14 6 190 186" : "14 6 172 186"}
      aria-hidden
      // The dark uniform needs an edge at night.
      className={`dark:drop-shadow-[0_0_1px_#a3bfd4] ${className}`}
    >
      {/* Long hair, the uniform and the face. */}

      <path
        d="M44 92Q32 140 42 166q14 6 26-4h64q12 10 26 4 10-26-2-74z"
        fill="#3fa9e0"
      />

      <path d="M20 214q2-42 44-50l36-6 36 6q42 8 44 50z" fill="#0f2f47" />
      <path d="M78 160l22 26 22-26-8-8H86z" fill="#fff" />
      <path d="M94 170h12l4 34H90z" fill="#6fcbf6" />
      <path d="M64 163l14-5 22 32-6 24z" fill="#1d4a6c" />
      <path d="M136 163l-14-5-22 32 6 24z" fill="#1d4a6c" />
      <path
        className="hidden xmas:block"
        d="M58 166q42 22 84 0l4 14q-26 12-56 11l-2 21H64l5-29q-8-1-15-3z"
        fill="#d93a40"
      />
      <path d="M88 142h24v16q-12 12-24 0z" fill="#f3c4a8" />

      <path
        d="M56 88q-3 38 14 54 14 13 30 13t30-13q17-16 14-54z"
        fill="#ffe6d3"
      />
      <ellipse cx="69" cy="130" rx="9" ry="5" fill="#ffb3a3" opacity=".8" />
      <ellipse cx="131" cy="130" rx="9" ry="5" fill="#ffb3a3" opacity=".8" />

      {isAwake && (
        <>
          <Eye />
          <g transform="translate(200 0) scale(-1 1)">
            <Eye />
          </g>
        </>
      )}
      {/* The fringe. */}

      <path
        d="M46 104Q42 70 60 62h80q18 8 14 42-7-4-10-20-3 13-13 18-2-9-6-15-4 13-19 18 1-10-2-17-8 14-27 17 3-8 2-13-7 7-9 16-2-6-3-12-4 12-11 16z"
        fill="#6fcbf6"
      />
      <path
        d="M46 78q-9 56 4 82 11-22 9-68zM154 78q9 56-4 82-11-22-9-68z"
        fill="#6fcbf6"
      />
      <path d="M143 82h10v26l-6-2q-4-5-6-12z" fill="#6fcbf6" />

      {isAwake ? (
        <path
          d="M64 111q8-14 27-7M136 111q-8-14-27-7"
          fill="none"
          stroke="#0f2f47"
          strokeLinecap="round"
          strokeWidth="4.5"
        />
      ) : (
        <path
          d="M67 114q12 9 24 0M109 114q12 9 24 0"
          fill="none"
          stroke="#0f2f47"
          strokeLinecap="round"
          strokeWidth="5"
        />
      )}
      {mood === "waving" && (
        <>
          <path
            d="M88 132q12 5 25-.5-.5 14-12 14.500-12-.5-13-14z"
            fill="#8c2f3f"
            stroke="#0f2f47"
            strokeWidth="3"
            strokeLinejoin="round"
          />
          <path
            d="M94 142q6-4.500 13-.5-3 3.500-6.500 3.500t-6.500-3z"
            fill="#ff8f8f"
          />
        </>
      )}
      {mood === "worried" && (
        <>
          <path
            d="M66 99q9-2 17-8M134 99q-9-2-17-8M90 141q5-6 10 0t10 0"
            fill="none"
            stroke="#0f2f47"
            strokeLinecap="round"
            strokeWidth="3.5"
          />
          <path
            d="M147 92q8 12 0 15-8-3 0-15z"
            fill="#fff"
            stroke="#3fa9e0"
            strokeWidth="2.5"
          />
        </>
      )}
      {mood === "asleep" && (
        <ellipse
          cx="100"
          cy="140"
          rx="5"
          ry="6"
          fill="#8c2f3f"
          stroke="#0f2f47"
          strokeWidth="3"
        />
      )}
      {/* The cap. */}

      <g transform="rotate(-5 100 60)">
        <g className="hidden xmas:block">
          <SantaHat />
        </g>
        <g className="hidden halloween:block">
          <WitchHat />
        </g>
        <g className="xmas:hidden halloween:hidden">
          <path d="M40 62Q24 34 54 24q46-14 92 0 30 10 14 38z" fill="#0f2f47" />
          <path
            d="M36 40q64-18 128 0-2 8-6 14-58-14-116 0-4-6-6-14z"
            fill="#1d4a6c"
            opacity=".55"
          />
          <path d="M44 53q56-14 112 0l-1 18q-55-13-110 0z" fill="#ffd44f" />
          <path
            d="M45 70q55-13 110 0 6 3 3 9-3 6-10 4-48-13-96 0-7 2-10-4-3-6 3-9z"
            fill="#0a2033"
          />
          <path
            d="M56 75q44-9 88 0"
            fill="none"
            stroke="#3d6b8d"
            strokeWidth="2.500"
            strokeLinecap="round"
          />
        </g>
        <g transform="translate(100 44) scale(.36) translate(-50 -50)">
          <g transform="rotate(-2 50 50)">
            <rect x="5" y="-4" width="90" height="108" rx="14" fill="#fff" />
            <path
              fill="#6fcbf6"
              d="M21 3h58a9 9 0 0 1 9 9v41a6.500 6.500 0 0 0-6.200 4.500H18.200A6.500 6.500 0 0 0 12 53V12a9 9 0 0 1 9-9z"
            />
            <path
              fill="#ffb92e"
              d="M18.200 61.500h63.600A6.500 6.500 0 0 0 88 66v22a9 9 0 0 1-9 9H21a9 9 0 0 1-9-9V66a6.500 6.500 0 0 0 6.200-4.500z"
            />
            <path
              fill="#0f2f47"
              d="M41 15h18l10.900 42.500H55.200L50 36l-5.200 21.500H30.100zM29 61.500h42L77.500 87H61.300l-3.400-14H42.100l-3.400 14H22.500z"
            />
          </g>
        </g>
        <CapExtras />
      </g>

      {mood === "waving" && (
        <g transform="translate(-17 6)">
          <path d="M158 196q22-14 24-52l20 4q0 44-26 66z" fill="#0f2f47" />
          <path d="M181 146l22 4-1 8-22-4z" fill="#ffd44f" />
          <path
            d="M182 146q-9-12-6-20 5-4 9 5l1-19q4-14 18-12 14 3 12 18l-5 22q-3 7-8 10z"
            fill="#fff"
            stroke="#0f2f47"
            strokeWidth="3"
            strokeLinejoin="round"
          />
        </g>
      )}
    </svg>
  );
}

function Eye() {
  return (
    <>
      <ellipse cx="79" cy="116" rx="9" ry="12" fill="#0f2f47" />
      <path d="M71 119q8 5 16 0-1 9-8 9t-8-9z" fill="#3fa9e0" />
      <circle cx="82" cy="110" r="3.600" fill="#fff" />
      <circle cx="75.500" cy="121" r="1.800" fill="#fff" />
    </>
  );
}

const SCENE_CLOUD =
  "M40 90a20 20 0 0 1 8-38 30 30 0 0 1 56-8 26 26 0 0 1 42 18 15 15 0 0 1 4 28z";

/** What a page shows when there's nothing else on it: Shasho at the station. */
export function EmptyStation({
  mood,
  children,
}: {
  mood: "worried" | "asleep";
  children: ReactNode;
}) {
  return (
    <div className="mx-auto max-w-3xl text-center">
      <div
        aria-hidden
        className="relative h-56 overflow-hidden rounded-xl bg-sky sm:h-68"
      >
        <svg
          viewBox="0 0 760 270"
          preserveAspectRatio="xMidYMax slice"
          className="absolute inset-0 size-full"
        >
          <path d={SCENE_CLOUD} className="fill-cloud/70" />
          <path
            d={SCENE_CLOUD}
            transform="translate(560 -20)"
            className="fill-cloud/70"
          />
          <path d="M0 232h760v38H0z" className="fill-town" />
          {/* These would be cut off on phones. */}
          <g className="max-sm:hidden">
            {mood === "worried" ? <LostSign /> : <Bench />}
          </g>
        </svg>
        <Shasho
          mood={mood}
          className={`absolute bottom-0 w-42 max-sm:left-1/2 max-sm:-translate-x-1/2 sm:w-50 ${mood === "worried" ? "sm:left-[53%]" : "sm:left-[9%]"}`}
        />
      </div>
      {children}
    </div>
  );
}

function LostSign() {
  return (
    <>
      <path d="M170 232V120h8v112z" fill="#0f2f47" />
      <rect
        x="104"
        y="84"
        width="140"
        height="56"
        rx="8"
        fill="#fff"
        stroke="#0f2f47"
        strokeWidth="5"
      />
      <text
        x="174"
        y="121"
        textAnchor="middle"
        fill="#0f2f47"
        className="font-display text-2xl font-extrabold"
      >
        ? ? ?
      </text>
    </>
  );
}

function Bench() {
  return (
    <>
      <path
        d="M430 186h190v12H430zM444 198h10v34h-10zM596 198h10v34h-10zM296 0h8v26h-8z"
        fill="#0f2f47"
      />
      <path d="M430 150h190v10H430zM430 166h190v10H430z" fill="#1d4a6c" />
      <circle
        cx="300"
        cy="50"
        r="30"
        fill="#fff"
        stroke="#0f2f47"
        strokeWidth="6"
      />
      <path
        d="M300 33v17h13"
        fill="none"
        stroke="#0f2f47"
        strokeLinecap="round"
        strokeWidth="5"
      />
    </>
  );
}
