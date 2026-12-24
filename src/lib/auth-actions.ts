"use server";

import { isAPIError } from "better-auth/api";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getAuth } from "./auth";
import { isProvider, safeReturnPath } from "./providers";

async function requireAuth() {
  const auth = getAuth();
  if (!auth) redirect("/sign-in");
  return { api: auth.api, headers: await headers() };
}

/** Sends API failures back to a page as an error code; rethrows the rest. */
function failTo(path: string, error: unknown): never {
  if (!isAPIError(error)) throw error;
  if (error.statusCode === 401) redirect("/sign-in");
  const code = String(error.body?.code ?? "unknown").toLowerCase();
  const stale = code === "session_expired" || code === "session_not_fresh";
  redirect(`${path}?error=${stale ? "session_not_fresh" : code}`);
}

export async function signIn(formData: FormData) {
  const provider = formData.get("provider");
  if (!isProvider(provider)) redirect("/sign-in?error=unknown");
  const auth = await requireAuth();
  const { url } = await auth.api
    .signInSocial({
      body: {
        provider,
        callbackURL: safeReturnPath(formData.get("next")),
        errorCallbackURL: "/sign-in",
      },
      headers: auth.headers,
    })
    .catch((error) => failTo("/sign-in", error));
  redirect(url ?? "/sign-in?error=unknown");
}

// The next three leave it to LeaveForm to load the home page.

export async function signOut() {
  const auth = await requireAuth();
  await auth.api.signOut({ headers: auth.headers });
}

/** On every device, such as a lost phone or a computer that isn't theirs. */
export async function signOutEverywhere() {
  const auth = await requireAuth();
  await auth.api.revokeSessions({ headers: auth.headers }).catch((error) => {
    console.error("Could not sign out everywhere", error);
    // Never to look as if it worked, also when it says that nobody's here.
    redirect("/account?error=sign_out_failed");
  });
  await auth.api.signOut({ headers: auth.headers }); // Clears the cookie here.
}

export async function deleteAccount() {
  const auth = await requireAuth();
  await auth.api
    .deleteUser({ body: {}, headers: auth.headers })
    .catch((error) => failTo("/account", error));
}

export async function connectLogin(formData: FormData) {
  const provider = formData.get("provider");
  if (!isProvider(provider)) redirect("/account?error=unknown");
  const auth = await requireAuth();
  const { url } = await auth.api
    .linkSocialAccount({
      body: {
        provider,
        callbackURL: "/account",
        errorCallbackURL: "/account",
      },
      headers: auth.headers,
    })
    .catch((error) => failTo("/account", error));
  redirect(url);
}

export async function disconnectLogin(formData: FormData) {
  const accountId = String(formData.get("accountId"));
  const auth = await requireAuth();
  // Better Auth checks that the login belongs to the signed-in user.
  await auth.api
    .unlinkAccount({ body: { accountId }, headers: auth.headers })
    .catch((error) => failTo("/account", error));
  redirect("/account");
}
