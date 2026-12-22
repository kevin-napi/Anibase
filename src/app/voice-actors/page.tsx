import type { Metadata } from "next";
import { PeopleSearch } from "@/components/people-search";
import { searchVoiceActors } from "@/lib/anilist";

export const metadata: Metadata = {
  title: "Voice actors",
  robots: { index: false, follow: false },
};

export default function Page({ searchParams }: PageProps<"/voice-actors">) {
  return (
    <PeopleSearch
      title="Voice actors"
      path="/voice-actors"
      personPath="/voice-actor"
      load={searchVoiceActors}
      searchParams={searchParams}
    />
  );
}
