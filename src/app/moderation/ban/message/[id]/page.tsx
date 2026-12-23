import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BanForm } from "@/components/ban-form";
import { getCurrentUser } from "@/lib/auth";
import { banLength } from "@/lib/ban";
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
  const ban = await getWriterBan(message.id);

  return (
    <>
      <p>
        <Link href="/moderation" className="underline hover:text-accent-ink">
          Moderation
        </Link>
      </p>
      <h1 className="mt-2 font-display text-4xl font-extrabold wrap-anywhere">
        Ban {message.name ?? "someone without a profile"}
      </h1>
      <p className="mt-4 mb-8 max-w-prose">
        They deleted their account. If they sign up again with the same login,
        the ban applies to the new account too.
      </p>
      {ban && (
        <p className="mb-8 wrap-anywhere">
          <span className="font-semibold">Banned {banLength(ban)}.</span>{" "}
          {ban.reason}
        </p>
      )}
      <BanForm
        key={String(ban?.until)}
        ban={banMessageWriter.bind(null, message.id)}
        isBanned={!!ban}
      />
    </>
  );
}
