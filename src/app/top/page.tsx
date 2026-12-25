import type { Metadata } from "next";
import { TopPage } from "@/components/top-page";

export const metadata: Metadata = {
  title: "Top anime",
  description:
    "The best and best loved anime: highest rated, most popular, airing now, movies and favorites.",
};

export default function Page({ searchParams }: PageProps<"/top">) {
  return <TopPage kind="anime" searchParams={searchParams} />;
}
