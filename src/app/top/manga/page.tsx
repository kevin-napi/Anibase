import type { Metadata } from "next";
import { TopPage } from "@/components/top-page";

export const metadata: Metadata = {
  title: "Top manga",
  description:
    "The best and best loved manga: highest rated, most popular, still running, light novels and favorites.",
};

export default function Page({ searchParams }: PageProps<"/top/manga">) {
  return <TopPage kind="manga" searchParams={searchParams} />;
}
