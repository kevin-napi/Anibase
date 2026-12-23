import { Suspense } from "react";
import { getMediaByIds } from "@/lib/anilist";
import { CutImage } from "./ticket";

type Covers = ReturnType<typeof getMediaByIds>;

/** Looks up covers in one request. Without AniList there just are none. */
export const loadCovers = (mediaIds: number[]): Covers =>
  getMediaByIds([...new Set(mediaIds)]).catch((error) => {
    console.error("Could not load episode covers", error);
    return new Map();
  });

type Props = {
  mediaId: number;
  covers: Covers;
  sizes: string;
  className: string;
};

/** The cover of an episode's anime. The page doesn't wait for it. */
export function EpisodeCover(props: Props) {
  return (
    <Suspense fallback={<CutImage src={null} {...sizeOf(props)} />}>
      <Cover {...props} />
    </Suspense>
  );
}

async function Cover(props: Props) {
  const cover = (await props.covers).get(props.mediaId)?.coverImage;
  return (
    <CutImage src={cover?.extraLarge} color={cover?.color} {...sizeOf(props)} />
  );
}

const sizeOf = ({ sizes, className }: Props) => ({ sizes, className });
