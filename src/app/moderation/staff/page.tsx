import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { StaffList } from "@/components/staff-list";
import { UploaderList } from "@/components/uploader-list";
import { getCurrentUser } from "@/lib/auth";
import { banLength, banName } from "@/lib/ban";
import { getStaffRole } from "@/lib/report-data";
import { getStaff, getUploaders } from "@/lib/staff-data";

export const metadata: Metadata = {
  title: "Moderation", // Doesn't give away what's here.
  robots: { index: false },
};

export default function StaffPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 pt-12 sm:px-6">
      <Suspense>
        <Staff />
      </Suspense>
    </div>
  );
}

async function Staff() {
  const user = await getCurrentUser();
  // Looks like any missing page to everyone else.
  if (!user || (await getStaffRole(user.id)) !== "owner") notFound();
  const [staff, uploaders] = await Promise.all([getStaff(), getUploaders()]);
  return (
    <>
      <p>
        <Link href="/moderation" className="underline hover:text-accent-ink">
          Moderation
        </Link>
      </p>
      <h1 className="mt-2 font-display text-4xl font-extrabold">Staff</h1>
      <p className="mt-4 mb-8 max-w-prose">
        Moderators settle reports, look after the forum and ban people. Admins
        can also give gifts on Discord and mute staff. Only owners see this
        page, and new owners are added in the database.
      </p>
      <StaffList
        viewerId={user.id}
        staff={staff.map(({ ban, ...member }) => ({
          ...member,
          // Written here, so that it's the same in the browser.
          status: ban && `${banName(ban)} ${banLength(ban)}`,
          isBanned: ban !== null && !ban.isMute,
        }))}
      />
      <UploaderList uploaders={uploaders} />
    </>
  );
}
