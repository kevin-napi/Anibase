import type { Metadata } from "next";
import { MediaSearch } from "@/components/media-search";

export const metadata: Metadata = {
  title: "Search manga",
  // Every filter combination is a URL; keep crawlers from spending our
  // AniList rate limit on them.
  robots: { index: false, follow: false },
};

export default function Page({ searchParams }: PageProps<"/manga/search">) {
  return <MediaSearch kind="manga" searchParams={searchParams} />;
}
