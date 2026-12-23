import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BanForm } from "@/components/ban-form";
import { UnbanButton } from "@/components/unban-button";
import { getCurrentUser } from "@/lib/auth";
import { banLength } from "@/lib/ban";
import { banPerson } from "@/lib/ban-actions";
import { getBan, getPerson } from "@/lib/ban-data";
import { NO_PROFILE } from "@/lib/forum";
import { isModerator } from "@/lib/report-data";

type Props = PageProps<"/moderation/ban/[id]">;

export const metadata: Metadata = {
  title: "Ban someone",
  robots: { index: false },
};

export default function BanPage({ params }: Props) {
  return (
    <div className="mx-auto max-w-2xl px-4 pt-12 sm:px-6">
      <Suspense>
        <BanSomeone params={params} />
      </Suspense>
    </div>
  );
}

async function BanSomeone({ params }: Pick<Props, "params">) {
  const { id } = await params;
  const user = await getCurrentUser();
  if (!user || !(await isModerator(user.id))) notFound();
  const [person, ban] = await Promise.all([getPerson(id), getBan(id)]);
  if (!person) notFound();

  return (
    <>
      <p>
        <Link href="/moderation" className="underline hover:text-accent-ink">
          Moderation
        </Link>
      </p>
      <h1 className="mt-2 font-display text-4xl font-extrabold wrap-anywhere">
        Ban {person.name ?? NO_PROFILE.toLowerCase()}
      </h1>
      {person.handle && (
        <p className="mt-1 text-muted">
          <Link
            href={`/u/${person.handle}`}
            className="hover:text-accent-ink hover:underline"
          >
            @{person.handle}
          </Link>
        </p>
      )}
      {person.isModerator ? (
        <p className="mt-6">Moderators can&apos;t be banned.</p>
      ) : (
        <>
          <p className="mt-4 mb-8 max-w-prose">
            They can still sign in, look around, keep their list and open boxes.
            They can&apos;t post, vote, review, report, add friends, write to
            them or change their profile. What they already wrote stays up until
            you remove it.
          </p>
          {ban && (
            <div className="mb-8">
              <p className="mb-3 wrap-anywhere">
                <span className="font-semibold">Banned {banLength(ban)}.</span>{" "}
                {ban.reason}
              </p>
              <UnbanButton userId={id} />
            </div>
          )}
          <BanForm
            key={String(ban?.until)}
            ban={banPerson.bind(null, id)}
            isBanned={!!ban}
          />
        </>
      )}
    </>
  );
}
