import type { ReactNode } from "react";
import { EMOTES, type EmoteName } from "@/lib/emotes";

const LINE =
  "fill-none stroke-ink stroke-[2.2] [stroke-linecap:round] [stroke-linejoin:round]";
const BLUSH = "#f58f7c";
const TEAR = "#4fb3e8";
const RED = "#e5484d";

const Eyes = ({ y = 14 }: { y?: number }) => (
  <>
    <ellipse cx="11" cy={y} rx="1.8" ry="2.4" className="fill-ink" />
    <ellipse cx="21" cy={y} rx="1.8" ry="2.4" className="fill-ink" />
  </>
);
const Cheeks = () => (
  <>
    <ellipse cx="7.5" cy="18.5" rx="2.4" ry="1.6" fill={BLUSH} />
    <ellipse cx="24.5" cy="18.5" rx="2.4" ry="1.6" fill={BLUSH} />
  </>
);
const HEART =
  "M0 2.200C-1.3-.8-5-.3-5 2.6-5 5.2-2 6.8 0 8.6 2 6.8 5 5.2 5 2.6 5-.3 1.3-.8 0 2.200z";
const STAR = "M0-4.2 1.2-1.2 4.2 0 1.2 1.2 0 4.2-1.2 1.2-4.2 0-1.2-1.200z";

/** What goes on the little sun's face. */
const FACES: Partial<Record<EmoteName, ReactNode>> = {
  smile: (
    <>
      <Eyes />
      <Cheeks />
      <path d="M12 19.500q4 3.5 8 0" className={LINE} />
    </>
  ),
  laugh: (
    <>
      <path d="m8.5 11 4 2.5-4 2.500M23.5 11l-4 2.5 4 2.5" className={LINE} />
      <path d="M10 18.500h12q-.5 7-6 7t-6-7z" className="fill-ink" />
      <path d="M12.5 23.500q3.5-2 7 0-1.5 2-3.5 2t-3.5-2z" fill={BLUSH} />
    </>
  ),
  starry: (
    <>
      <circle cx="10.5" cy="14" r="4.3" className="fill-ink" />
      <circle cx="21.5" cy="14" r="4.3" className="fill-ink" />
      <path d={STAR} transform="translate(10.5 14) scale(.8)" fill="#fff" />
      <path d={STAR} transform="translate(21.5 14) scale(.8)" fill="#fff" />
      <path d="M12.5 21h7q-.5 4-3.5 4t-3.5-4z" className="fill-ink" />
    </>
  ),
  love: (
    <>
      <path d={HEART} transform="translate(10.5 10)" fill={RED} />
      <path d={HEART} transform="translate(21.5 10)" fill={RED} />
      <path d="M12 21q4 3.5 8 0" className={LINE} />
    </>
  ),
  blush: (
    <>
      <path d="M8.5 14.500q2.5-3 5 0M18.5 14.500q2.5-3 5 0" className={LINE} />
      <ellipse cx="8" cy="19" rx="3.2" ry="2" fill={BLUSH} />
      <ellipse cx="24" cy="19" rx="3.2" ry="2" fill={BLUSH} />
      <path d="M13 20.500q1.5 2 3 0 1.5 2 3 0" className={LINE} />
    </>
  ),
  smug: (
    <>
      <path d="M8 12.500h6M18 12.500h6" className={LINE} />
      <path
        d="M9.5 13.500h4a2 2 0 0 1-4 0zM19.5 13.500h4a2 2 0 0 1-4 0z"
        className="fill-ink"
      />
      <path d="M12 21q5 2 8.5-2.5" className={LINE} />
    </>
  ),
  cool: (
    <>
      <path
        d="M4.5 11h23l-1 2.500q-1 4.5-5 4.5-3.5 0-4.5-4h-2q-1 4-4.5 4-4 0-5-4.500z"
        className="fill-ink"
      />
      <path d="m8.5 13-1 2.500M19.5 13l-1 2.5" stroke="#fff" />
      <path d="M12.5 22q4 2 7-.5" className={LINE} />
    </>
  ),
  think: (
    <>
      <path d="M8 10q2.5-2 5-.5M19 8.500q3-1 5 1" className={LINE} />
      <Eyes y={14.5} />
      <path d="M12.5 20.500q3-1.5 6 .5" className={LINE} />
      <path
        d="M8 30q-2-5 2-6l6-1.500q1.5 0 1 1.500l-3 1.500q3.5 1.5 1 4.500z"
        fill="#fff"
        className="stroke-ink"
      />
    </>
  ),
  shock: (
    <>
      <circle cx="10.5" cy="13" r="3.8" fill="#fff" className="stroke-ink" />
      <circle cx="21.5" cy="13" r="3.8" fill="#fff" className="stroke-ink" />
      <circle cx="10.5" cy="13" r="1.2" className="fill-ink" />
      <circle cx="21.5" cy="13" r="1.2" className="fill-ink" />
      <ellipse cx="16" cy="22.5" rx="2.8" ry="3.6" className="fill-ink" />
    </>
  ),
  sweat: (
    <>
      <Eyes />
      <path d="m11 21.5 2.5-1.5 2.5 1.5 2.5-1.5 2.5 1.5" className={LINE} />
      <path d="M26 3.500q4 5.5 0 7.5-4-2 0-7.500z" fill={TEAR} />
    </>
  ),
  cry: (
    <>
      <path
        d="M8.5 15h4.500v13.500q-3-.8-4.5-2.300zM19 15h4.500v11.200q-1.5 1.5-4.5 2.300z"
        fill={TEAR}
      />
      <path d="M8 14q2.5 2 5.5 0M18.5 14q3 2 5.5 0" className={LINE} />
      <path d="M13.5 23.500q2.5-4 5 0z" className={`${LINE} fill-ink`} />
    </>
  ),
  rage: (
    <>
      <path d="m7.5 10 6 3M24.5 10l-6 3" className={LINE} />
      <Eyes y={15.5} />
      <path d="M11.5 24q4.5-5 9 0" className={LINE} />
      <path
        d="M22.5 2.500v3.200q0 1.3-1.3 1.300H18M25.5 2.500v3.200q0 1.3 1.3 1.300H30M22.5 13v-1.700q0-1.3-1.3-1.300H18M25.5 13v-1.700q0-1.3 1.3-1.300H30"
        fill="none"
        stroke={RED}
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </>
  ),
  sleepy: (
    <>
      <path d="M8 14.500q2.5 2.5 5 0M18 14.500q2.5 2.5 5 0" className={LINE} />
      <ellipse cx="15.5" cy="21" rx="1.8" ry="2" className="fill-ink" />
      <circle cx="20.5" cy="22.5" r="3.5" fill="#d5effc" stroke={TEAR} />
      <path d="M23 2.500h5l-5 5.500h5" className={LINE} />
    </>
  ),
  dead: (
    <>
      <path
        d="m8.5 11.5 4 4m0-4-4 4M19.5 11.500l4 4m0-4-4 4"
        className={LINE}
      />
      <path d="M12 21.500h8" className={LINE} />
      <path d="M16 21.500h4v2.500a2 2 0 0 1-4 0z" fill={RED} />
    </>
  ),
};

const THINGS: Partial<Record<EmoteName, ReactNode>> = {
  heart: (
    <>
      <path d={HEART} transform="translate(16 7.5) scale(2.7)" fill="#b32f35" />
      <path d={HEART} transform="translate(16 6) scale(2.7)" fill={RED} />
      <path
        d="M7 11.500q.5-3 3.5-3.2"
        stroke="#fff"
        fill="none"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </>
  ),
  fire: (
    <>
      <path
        d="M17 2q1 5 5 9t4 9.500Q26 30 16 30T6 20.500Q6 15 10 11q.5 3 2.5 4Q12 7 17 2z"
        fill="#f0713a"
      />
      <path
        d="M16.5 15q5 4.5 5 9t-5.5 6-5.5-6q0-3 2.5-5 .5 1.5 1.5 2 .5-3 2-6z"
        className="fill-sun"
      />
    </>
  ),
  sparkles: (
    <>
      <path
        d={STAR}
        transform="translate(13 18) scale(2.7)"
        className="fill-sun"
      />
      <path
        d={STAR}
        transform="translate(25 8) scale(1.5)"
        className="fill-accent"
      />
      <path d={STAR} transform="translate(26 26)" fill={BLUSH} />
    </>
  ),
  ticket: (
    <g transform="rotate(-12 16 16)">
      <path d="M2 8h18v16H2v-5a3 3 0 0 0 0-6z" fill="#6fcbf6" />
      <path d="M21.5 8H30v5a3 3 0 0 0 0 6v5h-8.500z" className="fill-sun" />
      <path
        d="M11 11.5 12.4 15l3.6.3-2.8 2.3.9 3.6-3.1-2-3.1 2 .9-3.600L6 15.300l3.6-.3z"
        className="fill-ink"
      />
    </g>
  ),
};

/** One of the site's own emotes, as tall as the text around it needs. */
export function Emote({
  name,
  className = "size-[1.6em]",
}: {
  name: EmoteName;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 32 32"
      role="img"
      aria-label={EMOTES[name]}
      className={`inline-block align-[-0.4em] ${className}`}
    >
      <title>{`:${name}:`}</title>
      {FACES[name] ? (
        <>
          <circle cx="16" cy="17" r="13.5" fill="#e0a526" />
          <circle cx="16" cy="15.8" r="13.5" className="fill-sun" />
          {FACES[name]}
        </>
      ) : (
        THINGS[name]
      )}
    </svg>
  );
}
