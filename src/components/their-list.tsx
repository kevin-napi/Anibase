import Image from "next/image";
import Link from "@/components/quiet-link";
import { accentStyle } from "@/lib/accent";
import { displayTitle, humanize } from "@/lib/format";
import {
  isUnreleased,
  mediaLength,
  progressLabel,
  STATUS_LABELS,
  type ListEntry,
} from "@/lib/list";
import type { ListRow } from "@/lib/list-data";
import type { AnimeSummary, MediaKind } from "@/lib/types";

type Item = ListRow & {
  media: AnimeSummary;
  /** What the visitor has on their own list. */
  yours: ListEntry | undefined;
};

type Props = {
  kind: MediaKind;
  items: Item[];
  showStatus: boolean;
  /** Whether there's a visitor to compare with. */
  isCompared: boolean;
};

/** "3 of 12 episodes", or nothing where the section says enough. */
function progressOf(kind: MediaKind, { media, progress }: Item) {
  if (isUnreleased(media)) return "Not out yet";
  if (progress === 0) return null;
  const length = mediaLength(kind, media);
  // "12 episodes" once all are watched, instead of "12 of 12".
  return progressLabel(kind, progress, progress === length ? null : length);
}

/** How their covers are stamped: never quite straight. */
const TILTS = ["-rotate-8", "rotate-6", "-rotate-4", "rotate-9"];

/** Someone else's list as covers, stamped with their ratings. */
export function TheirCovers({ kind, items, showStatus }: Props) {
  return (
    <ul className="mt-7 grid grid-cols-3 gap-x-4 gap-y-7 sm:grid-cols-4 sm:gap-x-5 lg:grid-cols-6">
      {items.map((item, index) => {
        const { mediaId, media, status, score, yours } = item;
        const details = [
          showStatus && STATUS_LABELS[kind][status],
          status !== "completed" && progressOf(kind, item),
        ].filter(Boolean);
        return (
          <li key={mediaId} style={accentStyle(media.coverImage.color)}>
            <Link href={`/${kind}/${mediaId}`} className="group block">
              <div className="relative transition duration-300 group-hover:-translate-y-1">
                <div
                  className="relative aspect-[2/3] overflow-hidden rounded-lg bg-panel shadow-[0_3px_0_var(--color-line)]"
                  style={{
                    backgroundColor: media.coverImage.color ?? undefined,
                  }}
                >
                  {media.coverImage.extraLarge && (
                    <Image
                      src={media.coverImage.extraLarge}
                      alt=""
                      fill
                      sizes="(min-width: 1024px) 200px, (min-width: 640px) 25vw, 33vw"
                      className="object-cover"
                    />
                  )}
                </div>
                {score && (
                  <span
                    className={`absolute -right-2 -bottom-3 grid size-10 place-items-center rounded-full border-3 border-accent bg-panel font-display text-base font-extrabold outline-3 outline-page sm:size-13 sm:text-xl ${TILTS[index % TILTS.length]}`}
                  >
                    <span>
                      <span className="sr-only">Rated </span>
                      {score}
                    </span>
                  </span>
                )}
              </div>
              <h2
                className={`mt-3 line-clamp-2 text-sm font-semibold wrap-anywhere group-hover:text-accent-ink ${score ? "pr-7 sm:pr-10" : ""}`}
              >
                {displayTitle(media.title)}
              </h2>
              {details.length > 0 && (
                <p className="mt-0.5 text-sm text-muted">
                  {details.join(", ")}
                </p>
              )}
              {yours && (
                <p className="mt-0.5 text-sm text-muted">
                  You: {yours.score ?? STATUS_LABELS[kind][yours.status]}
                </p>
              )}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

const HEAD = "py-2 font-normal";
const WIDE = "max-sm:hidden pr-4 text-muted";

/** The same as thin rows, for long lists and to compare ratings. */
export function TheirTable({ kind, items, showStatus, isCompared }: Props) {
  return (
    <table className="mt-4 w-full border-collapse">
      <thead>
        <tr className="text-left text-sm text-muted">
          <th scope="col" className={HEAD}>
            Title
          </th>
          {showStatus && (
            <th scope="col" className={`${HEAD} ${WIDE}`}>
              Section
            </th>
          )}
          <th scope="col" className={`${HEAD} ${WIDE}`}>
            Type
          </th>
          <th scope="col" className={`${HEAD} ${WIDE}`}>
            Progress
          </th>
          <th scope="col" className={`${HEAD} w-14 text-center`}>
            {isCompared ? "Them" : "Rating"}
          </th>
          {isCompared && (
            <th scope="col" className={`${HEAD} w-14 text-center`}>
              You
            </th>
          )}
        </tr>
      </thead>
      <tbody>
        {items.map((item) => {
          const { mediaId, media, status, score, yours } = item;
          const progress = progressOf(kind, item);
          const details = [
            showStatus && STATUS_LABELS[kind][status],
            status !== "completed" && progress,
          ].filter(Boolean);
          return (
            <tr
              key={mediaId}
              className="group border-t border-line"
              style={accentStyle(media.coverImage.color)}
            >
              {/* Not the row: some versions of Safari don't place links in one. */}
              <th
                scope="row"
                className="relative py-1.5 pr-4 text-left font-semibold"
              >
                <div className="flex items-center gap-3">
                  <div
                    className="relative h-18 w-12 shrink-0 overflow-hidden rounded-sm bg-panel"
                    style={{
                      backgroundColor: media.coverImage.color ?? undefined,
                    }}
                  >
                    {media.coverImage.extraLarge && (
                      <Image
                        src={media.coverImage.extraLarge}
                        alt=""
                        fill
                        sizes="48px"
                        className="object-cover"
                      />
                    )}
                  </div>
                  <div className="min-w-0">
                    <Link
                      href={`/${kind}/${mediaId}`}
                      className="line-clamp-2 wrap-anywhere group-hover:text-accent-ink after:absolute after:inset-0"
                    >
                      {displayTitle(media.title)}
                    </Link>
                    {details.length > 0 && (
                      <p className="text-sm font-normal text-muted sm:hidden">
                        {details.join(", ")}
                      </p>
                    )}
                  </div>
                </div>
              </th>
              {showStatus && (
                <td className={WIDE}>{STATUS_LABELS[kind][status]}</td>
              )}
              <td className={WIDE}>
                {media.format ? humanize(media.format) : "–"}
              </td>
              <td className={WIDE}>{progress ?? "–"}</td>
              <td className="text-center">
                {score ? (
                  <span className="inline-grid size-9 place-items-center rounded-full bg-accent font-display font-extrabold text-ink">
                    {score}
                  </span>
                ) : (
                  <NotRated />
                )}
              </td>
              {isCompared && (
                <td className="text-center font-display font-bold text-muted">
                  {yours?.score ?? <NotRated />}
                </td>
              )}
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

const NotRated = () => (
  <span className="text-muted">
    <span aria-hidden>–</span>
    <span className="sr-only">Not rated</span>
  </span>
);
