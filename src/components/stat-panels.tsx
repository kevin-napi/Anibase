import type { ReactNode } from "react";

/** A sheet of paper with one topic of someone's stats. */
export function Panel({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="paper-shadow rounded-lg bg-panel p-6">
      <h2 className="font-display text-xl font-extrabold">{title}</h2>
      {children}
    </section>
  );
}

type Bar = {
  name: string;
  size: number;
  /** The size in words. */
  value: string;
  isBest?: boolean;
};

/** Bars next to each other, for comparing a few things. */
export function Bars({ bars, max }: { bars: Bar[]; max: number }) {
  return (
    <dl className="mt-4 space-y-2.5">
      {bars.map(({ name, size, value, isBest }) => (
        <div
          key={name}
          className="grid grid-cols-[7.5rem_1fr] items-center gap-3"
        >
          <dt>{name}</dt>
          <dd className="flex items-center gap-2 font-bold">
            <span className="h-4.5 flex-1">
              <span
                className={`block h-full rounded-sm ${isBest ? "bg-sun" : "bg-accent"}`}
                style={{ width: `${(size / max) * 100}%` }}
              />
            </span>
            <span className="w-9">{value}</span>
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** One number on a stub, and what it belongs to. */
export function SmallTicket({
  label,
  main,
  count,
  unit,
}: {
  label: string;
  main: ReactNode;
  count: string;
  unit: string;
}) {
  return (
    <div className="ticket-wide group relative flex">
      <div className="ticket-body min-w-0 flex-1 rounded-l-lg bg-panel px-5 py-4">
        <p className="text-muted">{label}</p>
        <p className="mt-1 font-display text-2xl leading-tight font-extrabold wrap-anywhere">
          {main}
        </p>
      </div>
      <p className="ticket-stub flex w-22 shrink-0 flex-col items-center justify-center rounded-r-lg border-l-2 border-dashed border-ink/35 bg-accent text-sm font-semibold text-ink">
        <span className="font-display text-3xl leading-none font-extrabold">
          {count}
        </span>{" "}
        {unit}
      </p>
    </div>
  );
}
