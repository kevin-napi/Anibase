import { humanize, outOfTen } from "@/lib/format";
import type { AnimeSummary } from "@/lib/types";

type Props = {
  media: Pick<AnimeSummary, "averageScore" | "format">;
  year?: number | null;
};

/** The score on a tiny ticket, then "2013 · TV". */
export function ScoreLine({ media, year }: Props) {
  const { averageScore, format } = media;
  const facts = [year, format && humanize(format)].filter(Boolean).join(" · ");
  if (!averageScore && !facts) return null;
  return (
    <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
      {averageScore !== null && averageScore > 0 && (
        <span className="score-ticket flex shrink-0 items-center gap-1 px-2 text-xs leading-4.5 font-bold text-accent-ink tabular-nums">
          <Star className="size-3" />
          <span className="sr-only">Score: </span>
          {outOfTen(averageScore)}
          <span className="sr-only"> out of 10. </span>
        </span>
      )}
      {facts && <span className="min-w-0 truncate">{facts}</span>}
    </span>
  );
}

function Star({ className }: { className: string }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      className={`shrink-0 fill-current ${className}`}
    >
      <path d="M12 1.8l3.1 6.6 7.2.9-5.3 5 1.4 7.1-6.4-3.5-6.4 3.5L7 14.3l-5.3-5 7.2-.9z" />
    </svg>
  );
}
