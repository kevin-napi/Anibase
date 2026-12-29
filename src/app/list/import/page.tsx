import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { ImportList } from "@/components/import-list";
import { getCurrentUser } from "@/lib/auth";
import { getListCounts } from "@/lib/list-data";

export const metadata: Metadata = { title: "Import a list" };

type Props = PageProps<"/list/import">;

export default function ImportPage({ searchParams }: Props) {
  return (
    <div className="mx-auto max-w-4xl px-4 pt-10 sm:px-6">
      <h1 className="font-display text-4xl font-extrabold">Import a list</h1>
      <p className="mt-3 max-w-prose">
        Bring your anime and manga over from another site, with every status,
        rating, and episode or chapter count, and the day you finished something
        if it&apos;s in there.
      </p>
      <Suspense>
        <Import searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Import({ searchParams }: Pick<Props, "searchParams">) {
  const { kind } = await searchParams;
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in?next=/list/import");
  const [anime, manga] = await Promise.all([
    getListCounts(user.id, "anime"),
    getListCounts(user.id, "manga"),
  ]);
  return (
    <ImportList
      kind={kind === "manga" ? "manga" : "anime"}
      hasList={{
        anime: Object.keys(anime).length > 0,
        manga: Object.keys(manga).length > 0,
      }}
    />
  );
}
