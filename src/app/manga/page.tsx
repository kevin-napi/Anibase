import type { Metadata } from "next";
import { MediaSearch } from "@/components/media-search";

export const metadata: Metadata = {
  title: "Manga",
  // Every filter combination is a URL; keep crawlers from spending our
  // AniList rate limit on them.
  robots: { index: false, follow: false },
};

export default function Page({ searchParams }: PageProps<"/manga">) {
  return <MediaSearch kind="manga" searchParams={searchParams} />;
}
