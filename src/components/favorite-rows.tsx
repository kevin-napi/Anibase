import Image from "next/image";
import type { CSSProperties, ReactNode } from "react";
import type { Voice } from "@/lib/anilist";
import { displayTitle } from "@/lib/format";
import type { AnimeSummary, MediaKind, Person } from "@/lib/types";
import Link from "./quiet-link";

// Up to five things beside each other. On phones they slide sideways, with
// room for what's tilted and for focus outlines, which the slider cuts off.
// `relative` keeps text for screen readers from widening the page.
const ROW =
  "relative -mx-4 mt-3 flex snap-x scroll-px-4 gap-4 overflow-x-auto px-4 pt-2 pb-4 sm:mx-0 sm:overflow-visible sm:px-0";
const ITEM = "w-32 shrink-0 snap-start sm:w-auto sm:max-w-40 sm:flex-1";

/** The rows take as much of the page as they need, beside or below each other. */
export const FavoriteRows = ({ children }: { children: ReactNode }) => (
  <div className="mt-12 flex flex-wrap gap-x-12 gap-y-10 empty:hidden">
    {children}
  </div>
);

type RowProps = {
  title: string;
  length: number;
  isRanked?: boolean;
  children: ReactNode;
};

function Row({ title, length, isRanked = false, children }: RowProps) {
  const List = isRanked ? "ol" : "ul";
  return (
    <section
      style={{ "--length": length } as CSSProperties}
      className="min-w-0 basis-full sm:grow-(--length) sm:basis-[max(11rem,var(--length)*7.2rem)]"
    >
      <h2 className="font-display text-2xl font-bold">{title}</h2>
      <List className={ROW}>{children}</List>
    </section>
  );
}

const PHOTO_TILTS = [
  "-rotate-3",
  "rotate-2",
  "-rotate-1",
  "rotate-3",
  "-rotate-2",
];

/** Favorite characters, as photos from the trip. */
export function TravelPhotos({ characters }: { characters: Person[] }) {
  return (
    <Row title="Traveling with" length={characters.length}>
      {characters.map(({ id, name, image }, index) => (
        <li key={id} className={ITEM}>
          <Link
            href={`/character/${id}`}
            className={`block h-full bg-white p-2 pb-2.5 text-center text-ink shadow-[0_3px_0_var(--color-line)] transition duration-300 hover:-translate-y-1 hover:rotate-0 ${PHOTO_TILTS[index]}`}
          >
            <span className="relative block aspect-[4/5] overflow-hidden bg-line">
              {image && (
                <Image
                  src={image}
                  alt=""
                  fill
                  sizes="160px"
                  className="object-cover"
                />
              )}
            </span>
            <span className="mt-2 line-clamp-2 font-display text-sm leading-tight font-bold wrap-anywhere">
              {name}
            </span>
          </Link>
        </li>
      ))}
    </Row>
  );
}

/** Favorite voice actors, each with a character they voice. */
export function VoiceRow({ voices }: { voices: Voice[] }) {
  return (
    <Row title="Favorite voices" length={voices.length}>
      {voices.map(({ id, name, image, knownFor }) => (
        <li key={id} className={ITEM}>
          <Link
            href={`/voice-actor/${id}`}
            className="group block text-center text-sm"
          >
            <span className="relative mx-auto block w-full max-w-30">
              <span className="relative block aspect-square overflow-hidden rounded-full bg-line">
                {image && (
                  <Image
                    src={image}
                    alt=""
                    fill
                    sizes="120px"
                    className="object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                )}
              </span>
              {knownFor && (
                <span className="absolute -right-1 bottom-0 size-11 overflow-hidden rounded-full border-3 border-page bg-line">
                  <Image
                    src={knownFor.image}
                    alt=""
                    fill
                    sizes="44px"
                    className="object-cover object-top"
                  />
                </span>
              )}
            </span>
            <span className="mt-2 line-clamp-2 leading-tight font-semibold wrap-anywhere group-hover:text-accent-ink">
              {name}
            </span>
            {knownFor && (
              <span className="mt-0.5 line-clamp-2 leading-tight wrap-anywhere text-muted">
                <span className="sr-only">, the voice of </span>
                {knownFor.name}
              </span>
            )}
          </Link>
        </li>
      ))}
    </Row>
  );
}

/** Favorite anime or manga, best first. */
export function CoverRow({
  kind,
  media,
}: {
  kind: MediaKind;
  media: AnimeSummary[];
}) {
  return (
    <Row title={`Favorite ${kind}`} length={media.length} isRanked>
      {media.map(({ id, title, coverImage }, index) => (
        <li key={id} className={ITEM}>
          <Link href={`/${kind}/${id}`} className="group block rounded-lg">
            <span
              className="relative block aspect-[2/3] overflow-hidden rounded-lg bg-panel shadow-[0_3px_0_var(--color-line)]"
              style={{ backgroundColor: coverImage.color ?? undefined }}
            >
              {coverImage.extraLarge && (
                <Image
                  src={coverImage.extraLarge}
                  alt=""
                  fill
                  sizes="160px"
                  className="object-cover transition-transform duration-300 group-hover:scale-105"
                />
              )}
              <span className="absolute bottom-0 left-0 min-w-9 rounded-tr-xl bg-sun px-2 pt-1 pb-0.5 text-center font-display text-2xl leading-none font-extrabold text-ink">
                <span className="sr-only">No. </span>
                {index + 1}
              </span>
            </span>
            <span className="mt-2 line-clamp-2 text-sm leading-snug font-semibold wrap-anywhere group-hover:text-accent-ink">
              {displayTitle(title)}
            </span>
          </Link>
        </li>
      ))}
    </Row>
  );
}
