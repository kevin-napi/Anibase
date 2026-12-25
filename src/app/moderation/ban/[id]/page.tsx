import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BanForm } from "@/components/ban-form";
import { UnbanButton } from "@/components/unban-button";
import { getCurrentUser } from "@/lib/auth";
import { banLength, banName } from "@/lib/ban";
import { banPerson, mutePerson } from "@/lib/ban-actions";
import { getBan, getPerson } from "@/lib/ban-data";
import { NO_PROFILE } from "@/lib/forum";
import { isModerator } from "@/lib/report-data";
import { sanctionFor } from "@/lib/staff";
import { mayMute } from "@/lib/staff-data";

type Props = PageProps<"/moderation/ban/[id]">;

export const metadata: Metadata = {
  title: "Ban or mute someone",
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
  const [person, ban, canMute] = await Promise.all([
    getPerson(id),
    getBan(id),
    mayMute(user.id),
  ]);
  if (!person) notFound();

  const isStaff = person.role !== null;
  const isSelf = id === user.id;
  const sanction = isSelf ? null : sanctionFor(person.role, canMute);
  // It would take the place of the ban, and be over sooner.
  const isBlocked = isStaff && ban !== null && !ban.isMute;

  return (
    <>
      <p>
        <Link href="/moderation" className="underline hover:text-accent-ink">
          Moderation
        </Link>
      </p>
      <h1 className="mt-2 font-display text-4xl font-extrabold wrap-anywhere">
        {isStaff ? "Mute" : "Ban"} {person.name ?? NO_PROFILE.toLowerCase()}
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
      <p className="mt-4 mb-8 max-w-prose">
        {sanction === "ban" ? (
          <>
            They can still sign in, look around, keep their list and open boxes.
            They can&apos;t post, vote, review, report, add friends, write to
            them or change their profile. What they already wrote stays up until
            you remove it.
          </>
        ) : sanction === "mute" ? (
          <>
            They keep their role and can still moderate, but not what they wrote
            themselves. They can&apos;t post, vote, review, report, add friends,
            write to them, change their profile or give gifts. What they already
            wrote stays up until you remove it.
          </>
        ) : isSelf ? (
          "You can't mute yourself."
        ) : person.role === "owner" ? (
          "Owners can't be banned or muted."
        ) : (
          "Staff can't be banned. Only owners and admins can mute them, and not while they're muted themselves."
        )}
      </p>
      {ban && (
        <div className="mb-8">
          <p className="mb-3 wrap-anywhere">
            <span className="font-semibold">
              {banName(ban)} {banLength(ban)}.
            </span>{" "}
            {ban.reason}
          </p>
          {(!isStaff || canMute) && (
            <UnbanButton userId={id} isMute={ban.isMute} />
          )}
        </div>
      )}
      {isBlocked && sanction ? (
        <p>
          One of their logins is banned. You can mute them once that&apos;s
          lifted.
        </p>
      ) : (
        sanction && (
          <BanForm
            key={`${sanction} ${ban?.until}`}
            ban={(sanction === "mute" ? mutePerson : banPerson).bind(null, id)}
            isMute={sanction === "mute"}
            isBanned={ban !== null && (isStaff || !ban.isMute)}
          />
        )
      )}
    </>
  );
}
