import { displayTitle } from "./format.ts";
import { isUnreleased, progressLabel } from "./list.ts";
import type { AnimeSummary } from "./types.ts";

/** Phones only show the first few of these. */
export const UP_NEXT = 6;

/** How long an episode is new, in seconds. */
export const NEW_FOR = 7 * 86_400;

type Aired = { episode: number; airingAt: number };

/** What AniList says about a show. Kept for hours, so a bit behind. */
export type UpNextMedia = Pick<
  AnimeSummary,
  "id" | "title" | "coverImage" | "status" | "episodes" | "nextAiringEpisode"
> & {
  /** The latest episode, if that aired in the last NEW_FOR seconds. */
  lastAired: Aired | null;
};

export type UpNextItem = {
  id: number;
  title: string;
  cover: AnimeSummary["coverImage"];
  /** The one to watch now. */
  episode: number;
  /** How much of the show is watched, from 0 to 1, or null if nobody knows. */
  watched: number | null;
  isNew: boolean;
  /** "3 episodes to watch" */
  label: string;
};

/** The latest episode with the time it aired, if that was lately. */
function latest(
  { nextAiringEpisode: next, lastAired }: UpNextMedia,
  seconds: number,
): Aired | null {
  return next && next.airingAt <= seconds ? next : lastAired;
}

/** How many episodes are out, or null if AniList doesn't say. */
export function episodesOut(
  media: UpNextMedia,
  /** In milliseconds. */
  now: number,
): number | null {
  const { episodes, nextAiringEpisode: next } = media;
  if (isUnreleased(media)) return 0;
  if (media.status === "FINISHED") return episodes;
  const unaired = next && next.airingAt * 1000 > now ? next.episode : null;
  const out = unaired
    ? unaired - 1
    : (latest(media, now / 1000)?.episode ?? null);
  // Nobody can watch more than the total, which can be behind.
  return out !== null && episodes ? Math.min(out, episodes) : out;
}

/** The next episode of each show that has one out, new episodes first. */
export function upNext(
  /** Those someone is watching, in the order to show them. */
  rows: { mediaId: number; progress: number }[],
  anime: Map<number, UpNextMedia>,
  now: number,
): UpNextItem[] {
  const items = rows.flatMap(({ mediaId, progress }): UpNextItem[] => {
    const media = anime.get(mediaId);
    if (!media) return [];
    const { episodes } = media;
    const out = episodesOut(media, now);
    const aired = latest(media, now / 1000)?.airingAt ?? -Infinity;
    if (progress >= (out ?? episodes ?? Infinity)) return [];
    const left = out === null ? null : out - progress;
    return [
      {
        id: mediaId,
        title: displayTitle(media.title),
        cover: media.coverImage,
        episode: progress + 1,
        watched: episodes ? progress / episodes : null,
        isNew: left === 1 && now / 1000 - aired <= NEW_FOR,
        label:
          left === null
            ? progressLabel("anime", progress, episodes)
            : `${left.toLocaleString("en-US")} ${left === 1 ? "episode" : "episodes"} to watch`,
      },
    ];
  });
  return [
    ...items.filter(({ isNew }) => isNew),
    ...items.filter(({ isNew }) => !isNew),
  ].slice(0, UP_NEXT);
}
