import Link from "next/link";
import { unstable_rethrow } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { countRequests } from "@/lib/friend-data";
import { boxDay } from "@/lib/loot";
import { hasOpenedBox } from "@/lib/loot-data";
import { signOut } from "@/lib/auth-actions";
import { markAllRead } from "@/lib/notification-actions";
import { countUnread, getReplies } from "@/lib/notification-data";
import { groupReplies } from "@/lib/notifications";
import { getOwnProfile, pictureUrl } from "@/lib/profile-data";
import { countOpenReports } from "@/lib/report-data";
import { Avatar } from "./avatar";
import { HeaderMenu } from "./header-menu";
import { NoticeList } from "./notice-list";

/** How many of the latest replies the bell looks at, and lines it shows. */
const LATEST = 20;
const LINES = 5;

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
  const [isBoxReady, profile, reports, requests, unread, replies] =
    await Promise.all([
      hasOpenedBox(user.id, boxDay(new Date()))
        .then((opened) => !opened)
        .catch(orFallback(false)),
      getOwnProfile(user.id).catch(orFallback(null)),
      countOpenReports(user.id).catch(orFallback(null)),
      countRequests(user.id).catch(orFallback(0)),
      countUnread(user.id).catch(orFallback(0)),
      getReplies(user.id, LATEST).catch(orFallback(null)),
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
    ...(reports === null
      ? []
      : [{ href: "/moderation", label: "Moderation", count: reports }]),
    { href: "/account", label: "Account settings" },
  ];
  const bell = (
    <>
      <svg viewBox="0 0 24 24" aria-hidden className="size-5 fill-current">
        <path d="M12 2a2 2 0 0 0-2 2v.3A7 7 0 0 0 5 11v5l-2 3h18l-2-3v-5a7 7 0 0 0-5-6.7V4a2 2 0 0 0-2-2zM9.5 20.5a2.5 2.5 0 0 0 5 0z" />
      </svg>
      {unread > 0 && (
        <span className="absolute -top-1 -right-1.5 grid h-4.5 min-w-4.5 place-items-center rounded-full border border-ink bg-sun px-1 text-xs leading-none font-bold text-ink">
          {unread > 9 ? "9+" : unread}
        </span>
      )}
    </>
  );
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
      <HeaderMenu
        label={unread ? `Notifications, ${unread} unread` : "Notifications"}
        button={bell}
        isRefreshed
        className="grid size-8 place-items-center rounded-full bg-panel transition-transform hover:rotate-12"
      >
        <div className="w-88 max-w-full">
          <div className="flex items-baseline justify-between gap-3 px-2 pt-1 pb-2">
            <h2 className="font-display text-lg font-bold">Notifications</h2>
            {unread > 0 && (
              <form action={markAllRead}>
                <button className="cursor-pointer text-sm underline hover:text-accent-ink">
                  Mark all as read
                </button>
              </form>
            )}
          </div>
          {replies ? (
            <NoticeList
              notices={groupReplies(replies).slice(0, LINES)}
              now={new Date()}
              isSmall
            />
          ) : (
            <p className="px-2 py-3">We couldn&apos;t load these.</p>
          )}
          {replies?.length !== 0 && (
            <Link
              href="/notifications"
              className="mt-1 block rounded-lg py-2.5 text-center text-sm font-semibold hover:bg-page"
            >
              See all
            </Link>
          )}
        </div>
      </HeaderMenu>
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
          <form action={signOut} className="border-t border-line pt-1">
            <button className={ROW}>Sign out</button>
          </form>
        </div>
      </HeaderMenu>
    </div>
  );
}
