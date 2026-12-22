import Link from "next/link";
import { unstable_rethrow } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { countRequests } from "@/lib/friend-data";
import { boxDay } from "@/lib/loot";
import { hasOpenedBox } from "@/lib/loot-data";
import { countUnread } from "@/lib/notification-data";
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
  const [isBoxReady, profile, reports, requests, unread] = await Promise.all([
    hasOpenedBox(user.id, boxDay(new Date()))
      .then((opened) => !opened)
      .catch(orFallback(false)),
    getOwnProfile(user.id).catch(orFallback(null)),
    countOpenReports(user.id).catch(orFallback(null)),
    countRequests(user.id).catch(orFallback(0)),
    countUnread(user.id).catch(orFallback(0)),
  ]);
  // The picture people chose for their profile is theirs here too.
  const image = profile
    ? await pictureUrl(profile.picture, user.image).catch(orFallback(null))
    : user.image;
  const news = [reports && "new reports", requests && "friend requests"].filter(
    Boolean,
  );
  return (
    <div className="flex items-center gap-2.5 sm:gap-4">
      <Link
        href="/notifications"
        aria-label={
          unread ? `Notifications, ${unread} unread` : "Notifications"
        }
        className="relative grid size-8 place-items-center rounded-full bg-panel transition-transform hover:rotate-12"
      >
        <svg viewBox="0 0 24 24" aria-hidden className="size-5 fill-current">
          <path d="M12 2a2 2 0 0 0-2 2v.3A7 7 0 0 0 5 11v5l-2 3h18l-2-3v-5a7 7 0 0 0-5-6.7V4a2 2 0 0 0-2-2zM9.5 20.5a2.5 2.5 0 0 0 5 0z" />
        </svg>
        {unread > 0 && (
          <span className="absolute -top-1 -right-1.5 grid h-4.5 min-w-4.5 place-items-center rounded-full border border-ink bg-sun px-1 text-xs leading-none font-bold text-ink">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </Link>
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
        aria-label={["Your account", ...news].join(", ")}
        className="relative rounded-full"
      >
        <Avatar name={profile?.name ?? user.name} image={image} size={36} />
        {news.length > 0 && (
          <span className="absolute top-0 right-0 size-2.5 rounded-full border border-ink bg-sun" />
        )}
      </Link>
    </div>
  );
}
