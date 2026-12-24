import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BanLeaver } from "@/components/ban-leaver";
import { getCurrentUser } from "@/lib/auth";
import { banKeptPostWriter } from "@/lib/ban-actions";
import { isRowId } from "@/lib/forum";
import { getKeptPost, getPostWriterBan } from "@/lib/kept-data";
import { isModerator } from "@/lib/report-data";

type Props = PageProps<"/moderation/ban/post/[id]">;

export const metadata: Metadata = {
  title: "Ban someone",
  robots: { index: false },
};

/** For reported posts and reviews from people who deleted their account. */
export default function BanWriterPage({ params }: Props) {
  return (
    <div className="mx-auto max-w-2xl px-4 pt-12 sm:px-6">
      <Suspense>
        <BanWriter params={params} />
      </Suspense>
    </div>
  );
}

async function BanWriter({ params }: Pick<Props, "params">) {
  const { id } = await params;
  const user = await getCurrentUser();
  if (!user || !(await isModerator(user.id))) notFound();
  const post = isRowId(Number(id)) ? await getKeptPost(Number(id)) : null;
  if (!post || post.userId) notFound();
  return (
    <BanLeaver
      name={post.name}
      current={await getPostWriterBan(post.id)}
      ban={banKeptPostWriter.bind(null, post.id)}
    />
  );
}
