import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { BanNotice } from "@/components/ban-notice";
import { AuthError } from "@/components/auth-error";
import { Avatar } from "@/components/avatar";
import { LeaveForm } from "@/components/leave-form";
import { NotificationSwitches } from "@/components/notification-switches";
import { enabledProviders, getAuth, getCurrentUser } from "@/lib/auth";
import {
  connectLogin,
  deleteAccount,
  disconnectLogin,
  signOut,
  signOutEverywhere,
} from "@/lib/auth-actions";
import { getBan } from "@/lib/ban-data";
import { countRequests } from "@/lib/friend-data";
import { getSwitches } from "@/lib/notification-data";
import { getOwnProfile } from "@/lib/profile-data";
import { countOpenReports } from "@/lib/report-data";
import { PROVIDER_LABELS, PROVIDERS } from "@/lib/providers";

export const metadata: Metadata = { title: "Your account" };

const BUTTON =
  "rounded-md border border-line px-4 py-2 font-semibold hover:border-accent hover:text-accent-ink";

export default function AccountPage({ searchParams }: PageProps<"/account">) {
  return (
    <div className="mx-auto max-w-xl px-4 pt-12">
      <h1 className="font-display text-4xl font-extrabold">Your account</h1>
      <Suspense>
        <Account searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Account({
  searchParams,
}: Pick<PageProps<"/account">, "searchParams">) {
  const { error } = await searchParams;
  const user = await getCurrentUser();
  const auth = getAuth();
  if (!user || !auth) {
    redirect(
      error === "sign_out_failed" ? `/sign-in?error=${error}` : "/sign-in",
    );
  }

  const [profile, reports, requests, ban, switches] = await Promise.all([
    getOwnProfile(user.id),
    countOpenReports(user.id),
    countRequests(user.id),
    getBan(user.id),
    getSwitches(user.id),
  ]);
  const accounts = await auth.api.listUserAccounts({
    headers: await headers(),
  });
  const connected = new Map(
    accounts.map((account) => [account.providerId, account.id]),
  );
  const enabled = enabledProviders();
  const providers = PROVIDERS.filter(
    (provider) => connected.has(provider) || enabled.includes(provider),
  );

  return (
    <>
      <AuthError code={error} />
      {ban && (
        <div className="mt-6">
          <BanNotice ban={ban} />
        </div>
      )}
      <div className="mt-8 flex flex-wrap items-center gap-4">
        <Avatar name={user.name} image={user.image} size={64} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-lg font-semibold">{user.name}</p>
          <p className="truncate text-muted">{user.email}</p>
        </div>
        <LeaveForm action={signOut}>
          <button className={BUTTON}>Sign out</button>
        </LeaveForm>
      </div>

      <h2 className="mt-12 font-display text-2xl font-bold">Public profile</h2>
      <p className="mt-2 text-muted">
        {profile
          ? `Anyone can see your page at /u/${profile.handle}.`
          : "You don't have one yet. Make a page to show off your favorites, list and characters."}
      </p>
      <div className="mt-4 flex flex-wrap gap-3">
        {profile && (
          <Link href={`/u/${profile.handle}`} className={BUTTON}>
            View profile
          </Link>
        )}
        <Link href="/account/profile" className={BUTTON}>
          {profile ? "Edit profile" : "Create your profile"}
        </Link>
      </div>

      <h2 className="mt-12 font-display text-2xl font-bold">Friends</h2>
      <p className="mt-2 text-muted">
        {requests === 0
          ? "Add people and see how similar your anime taste is."
          : `${requests} friend ${requests === 1 ? "request is" : "requests are"} waiting for you.`}
      </p>
      <Link href="/friends" className={`mt-4 inline-block ${BUTTON}`}>
        Open friends
      </Link>

      <h2 className="mt-12 font-display text-2xl font-bold">Notifications</h2>
      <p className="mt-2 text-muted">
        Choose what you hear about under the bell from now on.
      </p>
      <NotificationSwitches saved={switches} />

      {reports !== null && (
        <>
          <h2 className="mt-12 font-display text-2xl font-bold">Moderation</h2>
          <p className="mt-2 text-muted">
            {reports === 0
              ? "No reports to look at."
              : `${reports} ${reports === 1 ? "report" : "reports"} to look at.`}
          </p>
          <Link href="/moderation" className={`mt-4 inline-block ${BUTTON}`}>
            Open moderation
          </Link>
        </>
      )}

      <h2 className="mt-12 font-display text-2xl font-bold">
        Connected logins
      </h2>
      <p className="mt-2 text-muted">
        You can sign in with any login connected here.
      </p>
      <ul className="mt-4 divide-y divide-line border-y border-line">
        {providers.map((provider) => {
          const accountId = connected.get(provider);
          return (
            <li
              key={provider}
              className="flex min-h-16 items-center justify-between gap-4 py-3"
            >
              <span className="font-semibold">{PROVIDER_LABELS[provider]}</span>
              {accountId === undefined ? (
                <form action={connectLogin}>
                  <button name="provider" value={provider} className={BUTTON}>
                    Connect
                  </button>
                </form>
              ) : accounts.length > 1 ? (
                <form action={disconnectLogin}>
                  <button name="accountId" value={accountId} className={BUTTON}>
                    Disconnect
                  </button>
                </form>
              ) : (
                <span className="text-sm text-muted">Your only login</span>
              )}
            </li>
          );
        })}
      </ul>

      <h2 className="mt-12 font-display text-2xl font-bold">
        Signed in somewhere else?
      </h2>
      <p className="mt-2 text-muted">
        Lost a phone, or used a computer that isn&apos;t yours? This signs you
        out on every device, including this one.
      </p>
      <LeaveForm action={signOutEverywhere} className="mt-4">
        <button className={BUTTON}>Sign out everywhere</button>
      </LeaveForm>

      <details className="mt-12">
        <summary className="cursor-pointer text-muted hover:text-fg">
          Delete account
        </summary>
        <p className="mt-3">
          This permanently deletes your Anistub account and everything saved to
          it, including your forum posts. Topics you started stay up for the
          replies, without your name. Your conversations with friends are
          deleted for them too. If a message, forum post or review was reported,
          we keep a copy with its pictures, its writer&apos;s name and a
          scrambled code of their logins until a moderator has looked at it. The
          log of gifts and bot commands from our Discord server keeps Discord
          IDs for a year. It can&apos;t be undone.
          {ban &&
            ` Until your ${ban.isMute ? "mute" : "ban"} ends, we keep a scrambled code of your logins, so that a new account is ${ban.isMute ? "muted" : "banned"} too.`}
        </p>
        <LeaveForm action={deleteAccount} className="mt-4">
          <button className="rounded-md bg-red-700 px-4 py-2 font-semibold text-white hover:bg-red-600">
            Permanently delete my account
          </button>
        </LeaveForm>
      </details>
    </>
  );
}
