import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { StampGrid } from "@/components/stamps";
import { getCurrentUser } from "@/lib/auth";
import { BADGES, badgeStates } from "@/lib/badges";
import { getBadgeFacts } from "@/lib/passport-data";
import { parseHandle } from "@/lib/profile";
import { getProfileByHandle } from "@/lib/profile-data";

type Props = PageProps<"/u/[handle]/stamps">;

export const metadata: Metadata = {
  title: "Stamps",
  robots: { index: false },
};

export default function StampsPage({ params }: Props) {
  return (
    <div className="mx-auto max-w-5xl px-4 pt-10 sm:px-6">
      <Suspense>
        <Stamps params={params} />
      </Suspense>
    </div>
  );
}

async function Stamps({ params }: Pick<Props, "params">) {
  const handle = parseHandle((await params).handle);
  await connection();
  const profile = handle && (await getProfileByHandle(handle));
  if (!profile) notFound();
  const { name, showList, showCollection } = profile;
  const isOwn = (await getCurrentUser())?.id === profile.userId;
  const states = badgeStates(
    await getBadgeFacts(profile, isOwn ? "owner" : "everyone"),
  );
  const visible = states.filter((state) => state.status !== "private");
  const earned = visible.filter((state) => state.status === "earned");
  const open = visible.filter((state) => state.status === "open");
  const hidden = [
    ...(showList ? [] : (["list"] as const)),
    ...(showCollection ? [] : (["collection"] as const)),
  ];
  const what = hidden
    .map((from) => (from === "list" ? "list" : "characters"))
    .join(" and ");

  return (
    <>
      <h1 className="font-display text-4xl font-extrabold wrap-anywhere">
        {isOwn ? "Your stamps" : `Stamps of ${name}`}
      </h1>
      <Link
        href={`/u/${handle}`}
        className="mt-2 inline-block underline hover:text-accent-ink"
      >
        Back to {isOwn ? "your" : "the"} passport
      </Link>
      {what && (
        <p className="mt-5 max-w-prose text-muted">
          {isOwn
            ? `You hide your ${what}, so nobody else sees whether you have the stamps for that.`
            : `Their ${what} ${showCollection ? "is" : "are"} hidden, and so are the ${BADGES.length - visible.length} stamps for that, whether they have them or not.`}
        </p>
      )}
      <Part title="Earned" count={earned.length}>
        {earned.length > 0 ? (
          <StampGrid states={earned} isOwn={isOwn} hidden={hidden} />
        ) : (
          <p className="text-muted">None yet.</p>
        )}
      </Part>
      {open.length > 0 && (
        <Part title="Still to get" count={open.length}>
          <StampGrid states={open} isOwn={isOwn} hidden={hidden} />
        </Part>
      )}
    </>
  );
}

type PartProps = { title: string; count: number; children: React.ReactNode };

function Part({ title, count, children }: PartProps) {
  return (
    <section className="paper-shadow mt-8">
      <div className="passport-page rounded-2xl p-5 sm:p-8">
        <h2 className="mb-6 font-display text-2xl font-bold">
          {title}
          <span className="ml-3 font-sans text-base font-normal text-muted">
            {count}
          </span>
        </h2>
        {children}
      </div>
    </section>
  );
}
