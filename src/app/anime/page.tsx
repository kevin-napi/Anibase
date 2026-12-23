import type { Metadata } from "next";
import { BrowsePage } from "@/components/browse-page";

export const metadata: Metadata = {
  title: "Anime",
  description:
    "Browse anime by genre or theme, see what's trending, or let us surprise you.",
};

export default function Page({ searchParams }: PageProps<"/anime">) {
  return <BrowsePage kind="anime" searchParams={searchParams} />;
}
