import type { Badge, BadgeState } from "@/lib/badges";

const TILTS = [
  "-rotate-6",
  "rotate-3",
  "-rotate-2",
  "rotate-6",
  "rotate-2",
  "-rotate-4",
  "rotate-5",
  "-rotate-3",
];

/** Two rows of four. Phones show two rows of three, or three of two. */
const PLACES = 8;

/** On profiles: the hardest ones they have, then empty places. */
export function StampRow({ badges }: { badges: Badge[] }) {
  const shown = badges.slice(0, PLACES);
  return (
    <div className="grid grid-cols-2 min-[340px]:grid-cols-3 gap-x-3 gap-y-5 sm:grid-cols-4 sm:gap-x-4">
      <ul className="contents">
        {shown.map((badge, index) => (
          <li key={badge.id} className="text-center max-sm:nth-[n+7]:hidden">
            <Stamp badge={badge} tilt={TILTS[index]} />
            <p className="mt-2 text-xs leading-snug text-balance text-muted">
              {badge.done}
            </p>
          </li>
        ))}
      </ul>
      {TILTS.slice(shown.length).map((tilt, index) => (
        <span
          key={tilt}
          aria-hidden
          className={`mx-auto block aspect-square w-full max-w-30 scale-90 border-2 border-dashed border-line ${tilt} ${index % 2 ? "rounded-2xl" : "rounded-full"} ${shown.length + index >= 6 || (shown.length < 4 && shown.length + index >= 3) ? "max-sm:hidden" : ""}`}
        />
      ))}
    </div>
  );
}

type AllProps = {
  states: Exclude<BadgeState, { status: "private" }>[];
  /** How far along they are is only for themselves. */
  isOwn: boolean;
  /** Kinds of badges that others don't see. */
  hidden: Badge["from"][];
};

/** Both the earned and the open ones. */
export function StampGrid({ states, isOwn, hidden }: AllProps) {
  return (
    <ul className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-4 lg:grid-cols-5">
      {states.map((state, index) => {
        const { badge } = state;
        const isEarned = state.status === "earned";
        return (
          <li key={badge.id} className="text-center">
            <Stamp
              badge={badge}
              tilt={TILTS[index % TILTS.length]}
              isFaint={!isEarned}
            />
            <p className="mt-2.5 text-sm leading-snug text-balance">
              {isEarned ? badge.done : badge.how}
            </p>
            {isOwn && state.status === "open" && badge.goal > 1 && (
              <p className="mt-0.5 text-sm text-muted">
                {state.progress.toLocaleString("en-US")} of{" "}
                {badge.goal.toLocaleString("en-US")}
              </p>
            )}
            {isEarned && badge.from && hidden.includes(badge.from) && (
              <p className="mt-0.5 text-sm text-muted">Only you see this</p>
            )}
          </li>
        );
      })}
    </ul>
  );
}

type StampProps = { badge: Badge; tilt: string; isFaint?: boolean };

function Stamp({ badge, tilt, isFaint = false }: StampProps) {
  const isFilled = badge.shape === "hexagon" && !isFaint;
  const text = isFaint
    ? "text-muted"
    : isFilled
      ? "text-panel"
      : "text-(--ink)";
  return (
    <div
      data-ink={badge.ink}
      className={`@container relative mx-auto grid aspect-square w-full max-w-30 place-content-center justify-items-center ${isFaint ? "" : tilt} ${text}`}
    >
      <Outline shape={badge.shape} isFaint={isFaint} />
      <svg
        aria-hidden
        viewBox="0 0 24 24"
        className={`relative size-7 fill-none stroke-current stroke-[1.6] sm:size-8 ${isFaint ? "opacity-50" : ""}`}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d={badge.icon} />
      </svg>
      <h3 className="relative mt-1 w-15 font-display text-[0.625rem] leading-tight @min-[5.5rem]:w-19 @min-[5.5rem]:text-xs font-extrabold text-balance">
        {badge.name}
      </h3>
    </div>
  );
}

function Outline({
  shape,
  isFaint,
}: {
  shape: Badge["shape"];
  isFaint: boolean;
}) {
  const hexagon = "M50 2 92 26v48L50 98 8 74V26z";
  return (
    <svg
      aria-hidden
      viewBox="0 0 100 100"
      strokeLinejoin="round"
      strokeDasharray={isFaint ? "4 4" : undefined}
      className={`absolute inset-0 size-full fill-none ${isFaint ? "stroke-line" : "stroke-(--ink)"}`}
    >
      {shape === "round" && (
        <>
          <circle cx="50" cy="50" r="48" strokeWidth="2.5" />
          {!isFaint && <circle cx="50" cy="50" r="43.5" />}
        </>
      )}
      {shape === "square" && (
        <>
          <rect x="2" y="10" width="96" height="80" rx="10" strokeWidth="2.5" />
          {!isFaint && (
            <rect x="6.5" y="14.5" width="87" height="71" rx="6.5" />
          )}
        </>
      )}
      {shape === "hexagon" && (
        <path
          d={hexagon}
          strokeWidth="2.5"
          className={isFaint ? "" : "fill-(--ink)"}
        />
      )}
    </svg>
  );
}
