import { STREAK_GOAL, type Streak } from "@/lib/loot";

type Props = { streak: Streak; isOpened: boolean };

/** A strip of seven stubs, filled in for each box of the streak. */
export function StreakStrip({ streak, isOpened }: Props) {
  const { length, isDoubleToday } = streak;
  // Before today's box, a finished set of seven makes way for the next one.
  const isFresh = !isOpened && streak.progress === STREAK_GOAL;
  const progress = isFresh ? 0 : streak.progress;
  const left = STREAK_GOAL - progress;

  return (
    <div className="mt-6 max-w-3xl">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6">
        <h2 className="font-semibold">
          {length === 0 ? "Start a streak" : `${length}-box streak`}
        </h2>
        <p className="text-sm text-muted">
          {isDoubleToday
            ? isOpened
              ? "Today's was a double. The next one is 7 boxes away."
              : "Today's box is a double!"
            : `${left} more ${left === 1 ? "box" : "boxes"} until a double.`}
        </p>
      </div>
      <ol aria-hidden className="mt-3 flex gap-1.5">
        {Array.from({ length: STREAK_GOAL }, (_, i) => (
          <li
            key={i}
            className={`grid h-9 flex-1 place-items-center rounded font-display text-sm font-bold ${i < progress ? "bg-accent text-ink" : "bg-panel text-muted"}`}
          >
            {i + 1 === STREAK_GOAL ? "×2" : i + 1}
          </li>
        ))}
      </ol>
      <p className="mt-2 text-sm text-muted">
        Miss one day and your streak is safe. Miss two in a row and it starts
        over.
      </p>
    </div>
  );
}
