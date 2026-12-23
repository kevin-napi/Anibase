import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect, unstable_rethrow } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { Avatar } from "@/components/avatar";
import { BanNotice } from "@/components/ban-notice";
import { Blocked } from "@/components/blocked";
import { Conversation } from "@/components/conversation";
import { getCurrentUser } from "@/lib/auth";
import { getBan } from "@/lib/ban-data";
import { NO_PROFILE } from "@/lib/forum";
import { getFriendship } from "@/lib/friend-data";
import { getCorrespondent, getMessages } from "@/lib/message-data";
import { conversationHref, isUserId } from "@/lib/messages";
import { getOwnProfile, pictureUrl } from "@/lib/profile-data";

type Props = PageProps<"/messages/[id]">;

export const metadata: Metadata = {
  title: "Messages",
  robots: { index: false },
};

export default function ConversationPage({ params }: Props) {
  return (
    <div className="mx-auto max-w-3xl px-4 pt-12 sm:px-6">
      <Suspense>
        <ConversationWith params={params} />
      </Suspense>
    </div>
  );
}

async function ConversationWith({ params }: Pick<Props, "params">) {
  const { id } = await params;
  const user = await getCurrentUser();
  if (!isUserId(id)) notFound();
  if (!user) redirect(`/sign-in?next=${conversationHref(id)}`);
  if (id === user.id) notFound();
  const [messages, friendship, other, ban, profile] = await Promise.all([
    getMessages(user.id, id),
    getFriendship(user.id, id),
    getCorrespondent(id),
    getBan(user.id),
    getOwnProfile(user.id),
  ]);
  // Looks the same whether or not that person exists.
  if (!other || (!messages && friendship !== "friends")) notFound();

  const { author } = other;
  const name = author?.name ?? NO_PROFILE;
  const picture =
    author &&
    (await pictureUrl(author.picture, author.loginImage).catch((error) => {
      unstable_rethrow(error); // Next.js signals prerendering with errors.
      console.error("Could not load someone's picture", error);
      return null;
    }));

  let closed: ReactNode = null;
  if (friendship === "blocked") {
    closed = <p>You blocked {name}, so you can&apos;t write to each other.</p>;
  } else if (friendship !== "friends") {
    closed = <p>You can only write to your friends.</p>;
  } else if (ban) {
    closed = <BanNotice ban={ban} />;
  } else if (!profile) {
    closed = (
      <p>
        <Link
          href="/account/profile"
          className="underline hover:text-accent-ink"
        >
          Create your public profile
        </Link>{" "}
        to write to {name}.
      </p>
    );
  }
  const conversation = (
    <Conversation
      key={id}
      viewerId={user.id}
      otherId={id}
      name={name}
      saved={messages ?? { messages: [], hasOlder: false }}
      loadedAt={new Date()}
      closed={closed}
    />
  );

  return (
    <>
      <p>
        <Link href="/messages" className="underline hover:text-accent-ink">
          Messages
        </Link>
      </p>
      <h1 className="mt-3 flex items-center gap-4 font-display text-3xl leading-tight font-extrabold sm:text-4xl">
        <span className="shrink-0">
          <Avatar name={name} image={picture} size={56} />
        </span>
        <span className="min-w-0 wrap-anywhere">
          {author ? (
            <Link
              href={`/u/${author.handle}`}
              className="hover:text-accent-ink"
            >
              {name}
            </Link>
          ) : (
            name
          )}
        </span>
      </h1>
      {friendship === "blocked" ? (
        <div className="mt-6">
          <Blocked what="messages">{conversation}</Blocked>
        </div>
      ) : (
        conversation
      )}
    </>
  );
}
