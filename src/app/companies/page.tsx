import type { Metadata } from "next";
import { PeopleSearch } from "@/components/people-search";
import { searchCompanies } from "@/lib/anilist";

export const metadata: Metadata = {
  title: "Companies",
  robots: { index: false, follow: false },
};

export default function Page({ searchParams }: PageProps<"/companies">) {
  return (
    <PeopleSearch
      title="Companies"
      path="/companies"
      personPath="/company"
      load={searchCompanies}
      searchParams={searchParams}
    />
  );
}
