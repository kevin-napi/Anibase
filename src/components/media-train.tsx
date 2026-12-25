import Image from "next/image";
import type { BrowseRow, MediaCard } from "@/lib/browse";
import { displayTitle } from "@/lib/format";
import { searchHref } from "@/lib/search";
import { smallCover } from "@/lib/image-sizes";
import type { MediaKind } from "@/lib/types";
import { ScoreLine } from "./score-line";
import { TrainSlider } from "./train-slider";
import Link from "./quiet-link";

type Props = {
  kind: MediaKind;
  row: BrowseRow;
  /** Undefined while they're on their way. */
  media?: MediaCard[];
};

const WINDOW =
  "train-window train-stripe relative flex shrink-0 flex-col max-sm:snap-start bg-panel";
const GLASS =
  "relative block aspect-[2/3] w-(--window) shrink-0 overflow-hidden rounded-xl bg-line";
/** Holds two lines of title and one below, so all carriages are as tall. */
const LABEL = "mt-7 block h-18";

/** A row to slide through: a train with a cover in every window. */
export function MediaTrain({ kind, row, media }: Props) {
  if (media?.length === 0) return null;
  const href = searchHref(row.filters, kind);
  const List = row.isRanked ? "ol" : "ul";
  return (
    <section aria-label={row.title} data-tint={row.tint}>
      <TrainSlider
        title={row.title}
        link={
          <Link
            href={href}
            className="shrink-0 font-semibold underline hover:text-accent-ink"
          >
            See all<span className="sr-only"> of {row.title}</span>
          </Link>
        }
      >
        <Nose />
        <List className={`flex ${media ? "" : "animate-pulse"}`}>
          {media
            ? media.map((item, index) => (
                <Window
                  key={item.id}
                  kind={kind}
                  media={item}
                  rank={row.isRanked ? index + 1 : undefined}
                />
              ))
            : Array.from({ length: 14 }, (_, i) => (
                <li key={i} aria-hidden className={WINDOW}>
                  <span className={GLASS} />
                  <span className={LABEL} />
                </li>
              ))}
        </List>
        <Tail href={href} title={row.title} />
      </TrainSlider>
      <Rails />
    </section>
  );
}

function Window({
  kind,
  media,
  rank,
}: {
  kind: MediaKind;
  media: MediaCard;
  rank?: number;
}) {
  const { id, coverImage } = media;
  return (
    <li className={WINDOW}>
      <Link
        href={`/${kind}/${id}`}
        title={displayTitle(media.title)}
        className="group block rounded-xl"
      >
        <span
          className={GLASS}
          style={{ backgroundColor: coverImage.color ?? undefined }}
        >
          {coverImage.extraLarge && (
            <Image
              src={coverImage.extraLarge}
              alt=""
              fill
              sizes={smallCover(
                "(min-width: 1024px) 140px, (min-width: 640px) 25vw, 120px",
              )}
              className="object-cover transition-transform duration-300 group-hover:scale-105"
            />
          )}
          {rank && (
            <span className="absolute bottom-0 left-0 min-w-11 rounded-tr-xl bg-sun px-2 pt-1 pb-0.5 text-center font-display text-3xl leading-none font-extrabold text-ink">
              <span className="sr-only">No. </span>
              {rank}
            </span>
          )}
        </span>
        <span className={LABEL}>
          <span className="line-clamp-2 text-sm leading-snug font-semibold group-hover:text-accent-ink">
            {displayTitle(media.title)}
          </span>
          {/* On one line, as the carriages have no room for another. */}
          <span className="mt-1 block text-sm text-muted *:flex-nowrap">
            <ScoreLine media={media} />
          </span>
        </span>
      </Link>
    </li>
  );
}

/** The front of the train, with the driver's window. */
function Nose() {
  return (
    <div
      aria-hidden
      className="train-nose train-stripe relative w-16 shrink-0 overflow-hidden rounded-[4rem_0_0_1rem/12rem_0_0_1rem] bg-panel max-sm:snap-start sm:rounded-[7rem_0_0_1.5rem/14rem_0_0_1.5rem]"
    >
      <span className="absolute top-20 right-2.5 h-11 w-7 rounded-[2rem_0.25rem_0.25rem_0.5rem] bg-ink dark:bg-page sm:top-22 sm:right-4 sm:w-11 sm:rounded-[2.5rem_0.25rem_0.25rem_0.5rem]" />
      <span className="absolute bottom-7 left-3 size-3 rounded-full bg-sun sm:left-4" />
    </div>
  );
}

/** The back of it leads to the rest. */
function Tail({ href, title }: { href: string; title: string }) {
  return (
    <Link
      href={href}
      className="train-tail train-stripe relative flex w-28 shrink-0 snap-end flex-col items-center overflow-hidden rounded-[0_4rem_1rem_0/0_12rem_1rem_0] bg-panel pt-24 text-center font-display text-lg font-bold focus-visible:-outline-offset-4! hover:text-accent-ink"
    >
      See all
      <span className="sr-only"> of {title}</span>
    </Link>
  );
}

/** What the train stands on. */
function Rails() {
  return (
    <div
      aria-hidden
      className="h-2.5 border-t-3 sm:mx-auto sm:w-[min(100%-3rem,77rem)] border-muted bg-[repeating-linear-gradient(90deg,var(--color-line)_0_0.75rem,#0000_0.75rem_1.75rem)]"
    />
  );
}
