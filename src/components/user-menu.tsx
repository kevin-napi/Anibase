import Link from "next/link";
import { unstable_rethrow } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { boxDay } from "@/lib/loot";
import { hasOpenedBox } from "@/lib/loot-data";
import { getOwnProfile, pictureUrl } from "@/lib/profile-data";
import { countOpenReports } from "@/lib/report-data";
import { Avatar } from "./avatar";

/** The menu is on every page, so a failing part shouldn't take it down. */
function orFallback<T>(fallback: T) {
  return (error: unknown): T => {
    unstable_rethrow(error); // Next.js signals prerendering with errors.
    console.error("Could not load part of the menu", error);
    return fallback;
  };
}

export async function UserMenu() {
  const user = await getCurrentUser();
  if (!user) {
    return (
      <Link
        href="/sign-in"
        className="rounded-md bg-fg px-3 py-1.5 text-sm font-semibold text-page hover:bg-panel hover:text-fg"
      >
        Sign in
      </Link>
    );
  }
  const [isBoxReady, profile, reports] = await Promise.all([
    hasOpenedBox(user.id, boxDay(new Date()))
      .then((opened) => !opened)
      .catch(orFallback(false)),
    getOwnProfile(user.id).catch(orFallback(null)),
    countOpenReports(user.id).catch(orFallback(null)),
  ]);
  // The picture people chose for their profile is theirs here too.
  const image = profile
    ? await pictureUrl(profile.picture, user.image).catch(orFallback(null))
    : user.image;
  return (
    <div className="flex items-center gap-3 sm:gap-4">
      <Link
        href="/box"
        className="relative text-sm font-semibold hover:underline"
      >
        Daily box
        {isBoxReady && (
          <>
            <span className="absolute -top-0.5 -right-2 size-2.5 rounded-full border border-ink bg-sun" />
            <span className="sr-only"> (ready to open)</span>
          </>
        )}
      </Link>
      <Link href="/list" className="text-sm font-semibold hover:underline">
        My list
      </Link>
      <Link
        href="/account"
        aria-label={reports ? "Your account, new reports" : "Your account"}
        className="relative rounded-full"
      >
        <Avatar name={profile?.name ?? user.name} image={image} size={36} />
        {reports ? (
          <span className="absolute top-0 right-0 size-2.5 rounded-full border border-ink bg-sun" />
        ) : null}
      </Link>
    </div>
  );
}
