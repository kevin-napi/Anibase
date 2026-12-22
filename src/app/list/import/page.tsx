import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { ImportList } from "@/components/import-list";
import { getCurrentUser } from "@/lib/auth";
import { getListCounts } from "@/lib/list-data";

export const metadata: Metadata = { title: "Import a list" };

export default function ImportPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 pt-10 sm:px-6">
      <h1 className="font-display text-4xl font-extrabold">Import a list</h1>
      <p className="mt-3 max-w-prose">
        Bring your anime over from another site, with every status, rating and
        episode count.
      </p>
      <Suspense>
        <Import />
      </Suspense>
    </div>
  );
}

async function Import() {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in?next=/list/import");
  const counts = await getListCounts(user.id);
  return <ImportList hasList={Object.keys(counts).length > 0} />;
}
