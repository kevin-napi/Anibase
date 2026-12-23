import type { Metadata } from "next";
import { BrowsePage } from "@/components/browse-page";

export const metadata: Metadata = {
  title: "Manga",
  description:
    "Browse manga by genre or theme, see what's trending, or let us surprise you.",
};

export default function Page({ searchParams }: PageProps<"/manga">) {
  return <BrowsePage kind="manga" searchParams={searchParams} />;
}
