import type { ReactNode } from "react";

/** Paper cut-outs on a 40 by 40 sheet, by board id or other place. */
const ICONS: Record<string, ReactNode> = {
  // A television with rabbit ears.
  anime: (
    <>
      <path
        d="m13 4 7 8 7-8"
        className="fill-none stroke-ink stroke-3 [stroke-linecap:round]"
      />
      <rect x="4" y="11" width="32" height="23" rx="4" className="fill-ink" />
      <rect x="8" y="15" width="24" height="15" rx="2" className="fill-white" />
      <path d="M17 18v9l8-4.5z" className="fill-sun" />
    </>
  ),
  // A clapperboard.
  episodes: (
    <>
      <path d="M5 17h30v15q0 3-3 3H8q-3 0-3-3z" className="fill-ink" />
      <path d="m4 11 29-7 1.5 6-29 7z" className="fill-white" />
      <path
        d="m10.5 9.5 4 4.8 5-1.2-4-4.8zM20.5 7l4 4.8 5-1.2-4-4.8z"
        className="fill-ink"
      />
      <path d="M16 20.5v11l9-5.5z" className="fill-sun" />
    </>
  ),
  // An open book with panels.
  manga: (
    <>
      <path d="M3 9h34v25H3z" className="fill-ink" />
      <path d="M6 6q8 0 14 4v21q-6-4-14-4z" className="fill-white" />
      <path d="M34 6q-8 0-14 4v21q6-4 14-4z" className="fill-white" />
      <path d="M9 10q5 .5 8 2v5q-3-1.5-8-2z" className="fill-sun" />
      <path
        d="M9 19q5 .5 8 2v4q-3-1.5-8-2zM31 10q-5 .5-8 2v13q3-1.5 8-2z"
        className="fill-ink"
      />
      <path d="M20 10v21" className="stroke-ink stroke-2" />
    </>
  ),
  // A rosette.
  recommendations: (
    <>
      <path
        d="m12 21-5 15 6-2 4 4 4-14zM28 21l5 15-6-2-4 4-4-14z"
        className="fill-white"
      />
      <circle cx="20" cy="15" r="13" className="fill-ink" />
      <path
        d="m20 6 2.7 5.6 6.1.8-4.5 4.2 1.1 6.1L20 19.8l-5.4 2.9 1.1-6.1-4.5-4.2 6.1-.8z"
        className="fill-sun"
      />
    </>
  ),
  // A pencil and the line it drew.
  creations: (
    <>
      <path
        d="M5 35q7-6 12-1t18-2"
        className="fill-none stroke-white stroke-3 [stroke-linecap:round]"
      />
      <path d="m9 29 2-9 7 7z" className="fill-white" />
      <path d="m9 29 .8-3.6 2.8 2.8z" className="fill-ink" />
      <path d="m11 20 14-14 7 7-14 14z" className="fill-sun" />
      <path d="m25 6 2-2q2-1.5 4 0l3 3q1.5 2 0 4l-2 2z" className="fill-ink" />
    </>
  ),
  // A game pad with a music note above it.
  "games-and-music": (
    <>
      <path
        d="M18 3v9.5a3.5 3.5 0 1 0 2.5 3.3V7l6 1.5V5z"
        className="fill-white"
      />
      <path
        d="M11 17h18q6 0 7 9t-4 10q-3 0-6-5H14q-3 5-6 5-5-1-4-10t7-9z"
        className="fill-ink"
      />
      <path d="M11 20h3v3h3v3h-3v3h-3v-3H8v-3h3z" className="fill-white" />
      <circle cx="26" cy="26.5" r="2" className="fill-sun" />
      <circle cx="30" cy="22.5" r="2" className="fill-sun" />
    </>
  ),
  // A rice ball.
  "off-topic": (
    <>
      <path
        d="M20 4q4 0 7 5l8 15q4 10-6 11H11Q1 34 5 24L13 9q3-5 7-5z"
        className="fill-white"
      />
      <path d="M13 24h14v11H13z" className="fill-ink" />
      <circle cx="15.5" cy="17.5" r="1.8" className="fill-ink" />
      <circle cx="24.5" cy="17.5" r="1.8" className="fill-ink" />
      <path
        d="M18 19q2 2 4 0"
        className="fill-none stroke-ink stroke-2 [stroke-linecap:round]"
      />
    </>
  ),
  // A megaphone.
  announcements: (
    <>
      <path d="M10 24h7l2 11h-6z" className="fill-white" />
      <path d="M5 14h11v12H5q-2 0-2-2v-8q0-2 2-2z" className="fill-sun" />
      <path d="M14 14 30 5v30l-16-9z" className="fill-ink" />
      <path
        d="M34 15q3 5 0 10"
        className="fill-none stroke-white stroke-3 [stroke-linecap:round]"
      />
    </>
  ),
  // A speech bubble that smiles.
  introductions: (
    <>
      <path
        d="M9 5h22q6 0 6 6v12q0 6-6 6H20l-9 8v-8H9q-6 0-6-6V11q0-6 6-6z"
        className="fill-ink"
      />
      <circle cx="14" cy="14" r="2.2" className="fill-white" />
      <circle cx="26" cy="14" r="2.2" className="fill-white" />
      <path d="M12 19h16q-2 6-8 6t-8-6z" className="fill-sun" />
    </>
  ),
  // A light bulb.
  feedback: (
    <>
      <path
        d="M20 3a12 12 0 0 1 7 21.7V28H13v-3.3A12 12 0 0 1 20 3z"
        className="fill-sun"
      />
      <path
        d="m16 16 4 4 4-4M20 20v8"
        className="fill-none stroke-ink stroke-2 [stroke-linecap:round]"
      />
      <path d="M13 28h14v4q0 5-7 5t-7-5z" className="fill-ink" />
      <path d="M13 31h14v2H13z" className="fill-white" />
    </>
  ),
  // A magnifying glass.
  everything: (
    <>
      <path
        d="m25 25 10 10"
        className="stroke-ink stroke-6 [stroke-linecap:round]"
      />
      <circle
        cx="17"
        cy="17"
        r="11"
        className="fill-white stroke-ink stroke-4"
      />
      <path
        d="M11 17q0-6 6-6"
        className="fill-none stroke-sun stroke-3 [stroke-linecap:round]"
      />
    </>
  ),
  // Someone with a fringe.
  characters: (
    <>
      <path d="M4 38q0-14 16-14t16 14z" className="fill-ink" />
      <circle cx="20" cy="15" r="11" className="fill-white" />
      <path d="M8 17Q7 3 20 3t12 14q-7-1-10-6-4 6-14 6z" className="fill-ink" />
      <path d="m15 26 5 6 5-6z" className="fill-sun" />
    </>
  ),
  // A microphone.
  voices: (
    <>
      <path
        d="M8 18q0 12 12 12t12-12M20 30v7M13 37h14"
        className="fill-none stroke-ink stroke-3 [stroke-linecap:round]"
      />
      <rect x="13" y="2" width="14" height="23" rx="7" className="fill-white" />
      <path d="M13 14h14v4q0 7-7 7t-7-7z" className="fill-sun" />
    </>
  ),
  // An office building.
  companies: (
    <>
      <path d="M22 15h13v21H22z" className="fill-white" />
      <path d="M5 4h19v32H5z" className="fill-ink" />
      <path
        d="M9 9h4v4H9zM16 9h4v4h-4zM9 16h4v4H9zM16 16h4v4h-4zM9 23h4v4H9zM16 23h4v4h-4z"
        className="fill-sun"
      />
      <path d="M12 30h5v6h-5z" className="fill-white" />
      <path d="M28 20h3v3h-3zM28 27h3v3h-3z" className="fill-ink" />
    </>
  ),
  // Two people.
  users: (
    <>
      <circle cx="27" cy="12" r="7" className="fill-white" />
      <path d="M15 36q0-14 12-14t12 14z" className="fill-white" />
      <circle cx="14" cy="14" r="8" className="fill-ink" />
      <path d="M1 37q0-13 13-13t13 13z" className="fill-ink" />
      <path d="m9 25 5 6 5-6z" className="fill-sun" />
    </>
  ),
  // An envelope.
  messages: (
    <>
      <path d="M3 9h34v23q0 3-3 3H6q-3 0-3-3z" className="fill-ink" />
      <path d="M8 4h24v18l-12 8-12-8z" className="fill-white" />
      <path
        d="M13 10h14M13 16h9"
        className="stroke-sun stroke-3 [stroke-linecap:round]"
      />
      <path d="m3 15 17 11 17-11v17q0 3-3 3H6q-3 0-3-3z" className="fill-ink" />
      <path
        d="m5 33 11-9M35 33l-11-9"
        className="stroke-white stroke-2 [stroke-linecap:round]"
      />
    </>
  ),
  // Two speech bubbles.
  forum: (
    <>
      <path
        d="M5 4h19q4 0 4 4v9q0 4-4 4H13l-7 6v-6q-5 0-5-4V8q0-4 4-4z"
        className="fill-ink"
      />
      <path
        d="M18 15h17q4 0 4 4v9q0 4-4 4v6l-7-6H18q-4 0-4-4v-9q0-4 4-4z"
        className="fill-white"
      />
      <path
        d="M20 21h13M20 26h8"
        className="stroke-sun stroke-3 [stroke-linecap:round]"
      />
    </>
  ),
};

type Props = { board: string; isSmall?: boolean };

/** The picture next to a board's name. */
export function BoardIcon({ board, isSmall }: Props) {
  return (
    <span
      className={`grid shrink-0 place-items-center bg-accent ${isSmall ? "size-8 rounded-md" : "size-13 rounded-lg"}`}
    >
      <svg
        aria-hidden
        viewBox="0 0 40 40"
        className={isSmall ? "size-5.5" : "size-9"}
      >
        {ICONS[board]}
      </svg>
    </span>
  );
}
