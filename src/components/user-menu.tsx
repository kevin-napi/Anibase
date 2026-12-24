import Link from "next/link";
import { unstable_rethrow } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { countRequests } from "@/lib/friend-data";
import { boxDay } from "@/lib/loot";
import { hasOpenedBox } from "@/lib/loot-data";
import { signOut } from "@/lib/auth-actions";
import { countUnread, getLatest } from "@/lib/notification-data";
import { getOwnProfile, pictureUrl } from "@/lib/profile-data";
import { countOpenReports } from "@/lib/report-data";
import { Avatar } from "./avatar";
import { Bell } from "./bell";
import { HeaderMenu } from "./header-menu";
import { LeaveForm } from "./leave-form";
import { SameAccount } from "./same-account";

const ROW =
  "flex min-h-11 w-full cursor-pointer items-center justify-between gap-3 rounded-lg px-3 text-left font-semibold hover:bg-page";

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
  const now = new Date();
  const [isBoxReady, profile, reports, requests, unread, notices] =
    await Promise.all([
      hasOpenedBox(user.id, boxDay(now))
        .then((opened) => !opened)
        .catch(orFallback(false)),
      getOwnProfile(user.id).catch(orFallback(null)),
      countOpenReports(user.id).catch(orFallback(null)),
      countRequests(user.id).catch(orFallback(0)),
      countUnread(user.id).catch(orFallback(0)),
      getLatest(user.id, now).catch(orFallback(null)),
    ]);
  // The picture people chose for their profile is theirs here too.
  const image = profile
    ? await pictureUrl(profile.picture, user.image).catch(orFallback(null))
    : user.image;
  const news = [reports && "new reports", requests && "friend requests"].filter(
    Boolean,
  );
  const name = profile?.name ?? user.name;
  const places: { href: string; label: string; count?: number }[] = [
    profile
      ? { href: `/u/${profile.handle}`, label: "My profile" }
      : { href: "/account/profile", label: "Create your profile" },
    { href: "/friends", label: "Friends", count: requests },
    { href: "/messages", label: "Messages" },
    ...(reports === null
      ? []
      : [{ href: "/moderation", label: "Moderation", count: reports }]),
    { href: "/account", label: "Account settings" },
  ];
  const picture = (
    <>
      <Avatar name={name} image={image} size={36} />
      {news.length > 0 && (
        <span className="absolute top-0 right-0 size-2.5 rounded-full border border-ink bg-sun" />
      )}
    </>
  );

  return (
    <div className="relative flex items-center gap-2.5 sm:gap-4">
      <SameAccount userId={user.id} />
      <Bell news={{ unread, notices }} />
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
      <HeaderMenu
        label={["Your menu", ...news].join(", ")}
        button={picture}
        className="block rounded-full"
      >
        <div className="w-60 max-w-full">
          <div className="border-b border-line px-3 pt-1 pb-2.5">
            <p className="truncate font-display text-lg font-bold">{name}</p>
            {profile && (
              <p className="truncate text-sm text-muted">@{profile.handle}</p>
            )}
          </div>
          <ul className="pt-1">
            {places.map(({ href, label, count }) => (
              <li key={href}>
                <Link href={href} className={ROW}>
                  {label}
                  {count ? (
                    <span className="rounded-sm bg-sun px-1.5 text-sm text-ink">
                      {count}
                      <span className="sr-only"> waiting</span>
                    </span>
                  ) : null}
                </Link>
              </li>
            ))}
          </ul>
          <LeaveForm action={signOut} className="border-t border-line pt-1">
            <button className={ROW}>Sign out</button>
          </LeaveForm>
        </div>
      </HeaderMenu>
    </div>
  );
}
