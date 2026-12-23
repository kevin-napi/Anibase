import type { Metadata } from "next";
import Link from "next/link";
import { redirect, unstable_rethrow } from "next/navigation";
import { Suspense } from "react";
import { AddFriendForm } from "@/components/add-friend-form";
import { Avatar } from "@/components/avatar";
import { FriendButtons } from "@/components/friend-buttons";
import { MarkFriendsSeen } from "@/components/mark-seen";
import { SimilarityBar } from "@/components/similarity-bar";
import { getCurrentUser } from "@/lib/auth";
import { UnblockButton } from "@/components/unblock-button";
import {
  getBlocked,
  getContacts,
  getOverlaps,
  type Contact,
} from "@/lib/friend-data";
import { NO_PROFILE } from "@/lib/forum";
import { similarity, type Overlap } from "@/lib/friends";
import { countUnreadFriends } from "@/lib/notification-data";
import { getOwnProfile, pictureUrls } from "@/lib/profile-data";

export const metadata: Metadata = { title: "Friends" };

const PAGE_SIZE = 20;
/** Requests shown at once; answering one makes room for the next. */
const REQUESTS = 10;

export default function FriendsPage({ searchParams }: PageProps<"/friends">) {
  return (
    <div className="mx-auto max-w-3xl px-4 pt-12 sm:px-6">
      <h1 className="font-display text-4xl font-extrabold">Friends</h1>
      <Suspense>
        <Friends searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Friends({
  searchParams,
}: Pick<PageProps<"/friends">, "searchParams">) {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in?next=/friends");
  const [profile, contacts, blocked, unread] = await Promise.all([
    getOwnProfile(user.id),
    getContacts(user.id),
    getBlocked(user.id),
    countUnreadFriends(user.id),
  ]);

  const of = (friendship: Contact["friendship"]) =>
    contacts.filter((contact) => contact.friendship === friendship);
  const received = of("received");
  const sent = of("sent");
  const overlaps = await getOverlaps(
    user.id,
    of("friends").flatMap(({ userId, showList }) => (showList ? userId : [])),
  );
  const percent = ({ userId }: Contact) => {
    const overlap = overlaps.get(userId);
    return (overlap && similarity(overlap)) ?? -1;
  };
  const friends = of("friends").sort((a, b) => percent(b) - percent(a));

  const requested = Math.trunc(Number((await searchParams).page)) || 1;
  const lastPage = Math.max(1, Math.ceil(friends.length / PAGE_SIZE));
  const page = Math.min(Math.max(requested, 1), lastPage);

  // Together few enough for one AniList request.
  const shown = [
    ...received.slice(0, REQUESTS),
    ...friends.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    ...sent.slice(0, REQUESTS),
  ];
  const urls = await pictureUrls(shown).catch((error) => {
    unstable_rethrow(error); // Next.js signals prerendering with errors.
    console.error("Could not load friends' pictures", error);
    return [];
  });
  const pictures = new Map(shown.map((person, i) => [person.userId, urls[i]]));

  const section = (title: string, people: Contact[]) => {
    const visible = people.filter(({ userId }) => pictures.has(userId));
    return (
      visible.length > 0 && (
        <section className="mt-12">
          <h2 className="font-display text-2xl font-bold">
            {title} ({people.length})
          </h2>
          <ul className="mt-4 space-y-4">
            {visible.map((person) => (
              <Person
                key={person.userId}
                person={person}
                picture={pictures.get(person.userId) ?? null}
                overlap={overlaps.get(person.userId)}
              />
            ))}
          </ul>
        </section>
      )
    );
  };

  return (
    <>
      {unread > 0 && <MarkFriendsSeen />}
      <div className="mt-8">
        {profile ? (
          <>
            <AddFriendForm />
            <p className="mt-3 text-muted">
              Yours is @{profile.handle}. You can also add people from their
              profile.
            </p>
          </>
        ) : (
          <p>
            Friends find each other by their public profiles.{" "}
            <Link
              href="/account/profile"
              className="underline hover:text-accent-ink"
            >
              Create yours to add friends
            </Link>
          </p>
        )}
      </div>

      {section("Friend requests", received)}
      {section("Your friends", friends)}
      {friends.length === 0 && (
        <p className="mt-12 text-muted">
          No friends yet. Once you add someone, you&apos;ll see here how similar
          your anime taste is.
        </p>
      )}
      {lastPage > 1 && (
        <nav
          aria-label="Friend pages"
          className="mt-6 flex items-center justify-center gap-6"
        >
          {page > 1 && (
            <Link className="underline" href={`/friends?page=${page - 1}`}>
              Previous
            </Link>
          )}
          <span className="text-muted">
            Page {page} of {lastPage}
          </span>
          {page < lastPage && (
            <Link className="underline" href={`/friends?page=${page + 1}`}>
              Next
            </Link>
          )}
        </nav>
      )}
      {section("Waiting for an answer", sent)}
      {blocked.length > 0 && (
        <section className="mt-12">
          <h2 className="font-display text-2xl font-bold">
            Blocked ({blocked.length})
          </h2>
          <ul className="mt-4 divide-y divide-line border-y border-line">
            {blocked.map(({ userId, handle, name }) => (
              <li
                key={userId}
                className="flex min-h-16 items-center justify-between gap-4 py-3"
              >
                {handle && name ? (
                  <Link
                    href={`/u/${handle}`}
                    className="min-w-0 font-semibold wrap-anywhere hover:text-accent-ink"
                  >
                    {name}
                  </Link>
                ) : (
                  <span className="text-muted">{NO_PROFILE}</span>
                )}
                <UnblockButton userId={userId} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

function Person({
  person,
  picture,
  overlap,
}: {
  person: Contact;
  picture: string | null;
  overlap: Overlap | undefined;
}) {
  const { handle, name, friendship } = person;
  return (
    <li className="flex flex-col gap-4 rounded-lg bg-panel p-4 shadow-[0_3px_0_var(--color-line)] sm:flex-row sm:items-center">
      <Link
        href={`/u/${handle}`}
        className="flex min-w-0 flex-1 items-center gap-3 hover:text-accent-ink"
      >
        <span className="shrink-0">
          <Avatar name={name} image={picture} size={48} />
        </span>
        <span className="min-w-0">
          <span className="block truncate font-semibold">{name}</span>
          <span className="block truncate text-sm text-muted">@{handle}</span>
        </span>
      </Link>
      {overlap && (
        <div className="sm:w-60">
          <SimilarityBar overlap={overlap} handle={handle} name={name} />
        </div>
      )}
      <FriendButtons handle={handle} name={name} friendship={friendship} />
    </li>
  );
}
