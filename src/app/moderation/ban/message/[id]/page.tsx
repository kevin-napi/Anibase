import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BanLeaver } from "@/components/ban-leaver";
import { getCurrentUser } from "@/lib/auth";
import { banMessageWriter } from "@/lib/ban-actions";
import { isRowId } from "@/lib/forum";
import { getKeptMessage, getWriterBan } from "@/lib/message-data";
import { isModerator } from "@/lib/report-data";

type Props = PageProps<"/moderation/ban/message/[id]">;

export const metadata: Metadata = {
  title: "Ban someone",
  robots: { index: false },
};

/** For reported messages from people who deleted their account. */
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
  const message = isRowId(Number(id)) ? await getKeptMessage(Number(id)) : null;
  if (!message || message.userId) notFound();
  return (
    <BanLeaver
      name={message.name}
      current={await getWriterBan(message.id)}
      ban={banMessageWriter.bind(null, message.id)}
    />
  );
}
