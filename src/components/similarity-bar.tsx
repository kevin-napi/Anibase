import Link from "next/link";
import { MIN_WATCHED, similarity, verdict, type Overlap } from "@/lib/friends";

type Props = {
  overlap: Overlap;
  /** Of whom to link the shared anime; left out on that page itself. */
  handle?: string;
  name: string;
};

/** A small bar that shows how alike the viewer's and someone's anime are. */
export function SimilarityBar({ overlap, handle, name }: Props) {
  const percent = similarity(overlap);
  if (percent === null) {
    const who = overlap.yours < MIN_WATCHED ? "you have" : `${name} has`;
    return (
      <p className="text-sm text-muted wrap-anywhere">
        See how similar you are once {who} {MIN_WATCHED} watched anime.
      </p>
    );
  }
  const { shared } = overlap;
  return (
    <div className="max-w-xs">
      <p className="flex items-baseline justify-between gap-3 text-sm">
        <span className="font-semibold">
          <span className="font-display text-xl font-extrabold">
            {percent}%
          </span>{" "}
          similar
        </span>
        <span>{verdict(percent)}</span>
      </p>
      <div
        aria-hidden
        className="mt-1 h-3.5 overflow-hidden rounded-full border-2 border-fg bg-page"
      >
        <div
          className={`h-full border-fg bg-sun${percent > 0 ? " border-r-2" : ""}`}
          style={{ width: `${percent}%` }}
        />
      </div>
      {shared > 0 && handle && (
        <Link
          href={`/u/${handle}/shared`}
          className="mt-1.5 inline-block text-sm underline hover:text-accent-ink"
        >
          {shared} anime in common
        </Link>
      )}
    </div>
  );
}
