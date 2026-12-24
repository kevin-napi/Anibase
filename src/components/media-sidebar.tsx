import Image from "next/image";
import { connection } from "next/server";
import { Suspense, type ReactNode } from "react";
import { displayTitle, humanize } from "@/lib/format";
import {
  bestRankings,
  linkDetail,
  runDates,
  runLabel,
  storyTags,
  usefulLinks,
} from "@/lib/media-extras";
import { themeHref, themeOfTag } from "@/lib/themes";
import type { MediaDetail, MediaKind } from "@/lib/types";
import { EpisodeCountdown } from "./episode-countdown";
import Link from "./quiet-link";

const PANEL = "rounded-lg bg-panel p-4 shadow-[0_3px_0_var(--color-line)]";
const HEADING = "mb-2.5 text-sm font-bold";

type Props = { kind: MediaKind; media: MediaDetail };

/** The left side of an anime's or manga's page, from the top. */
export function MediaFacts({ kind, media }: Props) {
  return (
    <div className="space-y-4">
      {media.nextAiringEpisode && (
        <Suspense fallback={<div className="h-36 rounded-lg bg-panel" />}>
          <NextEpisode media={media} />
        </Suspense>
      )}
      <Facts kind={kind} media={media} />
    </div>
  );
}

/** The rest of the left side. */
export function MediaExtras({ kind, media }: Props) {
  const { watch, official } = usefulLinks(media.externalLinks);
  const tags = storyTags(media.tags);
  return (
    <div className="space-y-4">
      <Stamps rankings={media.rankings} />
      {watch.length > 0 && (
        <section className={PANEL}>
          <h2 className={HEADING}>
            {kind === "anime" ? "Where to watch" : "Where to read"}
          </h2>
          <Links links={watch} />
          <p className="mt-2.5 text-xs text-muted">
            Some may not be available in your country.
          </p>
        </section>
      )}
      {official.length > 0 && (
        <section className={PANEL}>
          <h2 className={HEADING}>Official pages</h2>
          <Links links={official} />
        </section>
      )}
      {tags.length > 0 && (
        <section className={PANEL}>
          <h2 className={HEADING}>In this story</h2>
          <ul className="flex flex-wrap gap-1.5">
            {tags.map((tag) => {
              const theme = themeOfTag(tag);
              return (
                <li key={tag.name} className="text-xs font-semibold">
                  {theme ? (
                    <Link
                      href={themeHref(kind, theme.slug)}
                      className="block rounded-full border border-line px-2.5 py-0.5 underline decoration-line underline-offset-2 hover:border-accent hover:bg-accent hover:text-ink"
                    >
                      {theme.name}
                    </Link>
                  ) : (
                    <span className="block rounded-full border border-line px-2.5 py-0.5">
                      {tag.name}
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}

async function timeOfRequest() {
  await connection(); // Or it would be the time of the build.
  return Date.now();
}

async function NextEpisode({ media }: Pick<Props, "media">) {
  const now = await timeOfRequest();
  const next = media.nextAiringEpisode!;
  return (
    <EpisodeCountdown
      episode={next.episode}
      isFinale={next.episode === media.episodes}
      airingAt={next.airingAt}
      now={now}
    />
  );
}

function Facts({ kind, media }: Props) {
  const authors =
    kind === "manga"
      ? media.staff.edges
          .filter(({ role }) => /^(story|art|original creator)/i.test(role))
          .map(({ node }) => node.name.full)
      : [];
  const studios = media.studios.nodes.map(({ id, name }, index) => (
    <span key={id}>
      {index > 0 && ", "}
      <Link
        href={`/company/${id}`}
        className="underline decoration-line underline-offset-2 hover:text-accent-ink"
      >
        {name}
      </Link>
    </span>
  ));
  const facts: [string, ReactNode][] = [
    ["Format", media.format && humanize(media.format)],
    ["Status", media.status && humanize(media.status)],
    ["Episodes", media.episodes],
    ["Chapters", media.chapters],
    ["Volumes", media.volumes],
    ["Episode length", media.duration && `${media.duration} min`],
    [
      "Season",
      media.season &&
        media.seasonYear &&
        `${humanize(media.season)} ${media.seasonYear}`,
    ],
    [runLabel(kind, media.status), runDates(media)],
    ["Author", authors.join(", ")],
    ["Studio", studios.length > 0 && studios],
    ["Source", media.source && humanize(media.source)],
    ["On lists", media.popularity?.toLocaleString("en-US")],
    [
      "Native title",
      media.title.native !== displayTitle(media.title) && media.title.native,
    ],
  ];
  return (
    <dl
      className={`${PANEL} grid grid-cols-2 gap-x-4 gap-y-2.5 text-sm min-[360px]:grid-cols-3 md:block md:space-y-1.5`}
    >
      {facts.map(
        ([label, value]) =>
          value && (
            <div key={label} className="md:flex md:justify-between md:gap-3">
              <dt className="shrink-0 text-muted">{label}</dt>
              <dd className="font-semibold wrap-anywhere md:text-right">
                {value}
              </dd>
            </div>
          ),
      )}
    </dl>
  );
}

/** Its best rankings, like stamps in a passport. */
function Stamps({ rankings }: Pick<MediaDetail, "rankings">) {
  const best = bestRankings(rankings);
  if (best.length === 0) return null;
  return (
    <section>
      <h2 className="sr-only">Rankings on AniList</h2>
      <ul className="flex justify-around gap-3 py-1">
        {best.map(({ rank, what, when }, index) => (
          <li
            key={what}
            className={`grid size-26 place-content-center rounded-full border-2 border-accent-ink text-center text-accent-ink outline-1 -outline-offset-6 outline-accent-ink outline-dashed ${index === 0 ? "-rotate-8" : "rotate-6"}`}
          >
            <span className="text-[0.6875rem] leading-tight font-semibold">
              {what}
            </span>
            <span className="font-display text-2xl leading-none font-extrabold">
              #{rank}
            </span>
            <span className="text-[0.6875rem] leading-tight font-semibold">
              {when}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Links({ links }: { links: MediaDetail["externalLinks"] }) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 md:block">
      {links.map((link) => {
        const detail = linkDetail(link, links);
        return (
          <li key={link.url}>
            <a
              href={link.url!}
              target="_blank"
              rel="noopener noreferrer nofollow"
              className="group flex items-center gap-2.5 py-1 text-sm font-semibold hover:text-accent-ink"
            >
              <span
                className="grid size-6 shrink-0 place-items-center rounded-md bg-ink ring-1 ring-line"
                style={{ backgroundColor: safeColor(link.color) }}
              >
                {link.icon?.startsWith("https://s4.anilist.co/") ? (
                  <Image src={link.icon} alt="" width={16} height={16} />
                ) : (
                  <Globe />
                )}
              </span>
              <span className="min-w-0 truncate">
                {link.site}
                {detail && (
                  <span className="font-normal text-muted"> {detail}</span>
                )}
              </span>
              <span className="sr-only"> (opens a new tab)</span>
            </a>
          </li>
        );
      })}
    </ul>
  );
}

const safeColor = (color: string | null) =>
  color && /^#[0-9a-f]{6}$/i.test(color) ? color : undefined;

function Globe() {
  return (
    <svg
      viewBox="0 0 16 16"
      className="size-4 fill-none stroke-white stroke-[1.4]"
      aria-hidden
    >
      <circle cx="8" cy="8" r="6" />
      <path d="M2 8h12M8 2q-5 6 0 12M8 2q5 6 0 12" />
    </svg>
  );
}
