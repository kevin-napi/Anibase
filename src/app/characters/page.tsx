import type { Metadata } from "next";
import { PeopleSearch } from "@/components/people-search";
import { searchCharacters } from "@/lib/anilist";

export const metadata: Metadata = {
  title: "Characters",
  robots: { index: false, follow: false },
};

export default function Page({ searchParams }: PageProps<"/characters">) {
  return (
    <PeopleSearch
      title="Characters"
      path="/characters"
      personPath="/character"
      load={searchCharacters}
      searchParams={searchParams}
    />
  );
}
