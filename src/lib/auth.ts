import "server-only";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { drizzle } from "drizzle-orm/node-postgres";
import { headers } from "next/headers";
import { cache } from "react";
import * as schema from "@/db/schema";
import { PROVIDERS, type Provider } from "./providers";

const DAY = 60 * 60 * 24;

function providerCredentials(provider: Provider) {
  const prefix = provider.toUpperCase();
  const clientId = process.env[`${prefix}_CLIENT_ID`];
  const clientSecret = process.env[`${prefix}_CLIENT_SECRET`];
  return clientId && clientSecret ? { clientId, clientSecret } : undefined;
}

export function enabledProviders(): Provider[] {
  return getAuth() ? PROVIDERS.filter(providerCredentials) : [];
}

// Logins only prove who someone is. We never call Discord or Google afterwards,
// so their tokens are dropped instead of stored.
const withoutTokens = async <T extends object>(account: T) => ({
  data: { ...account, accessToken: null, refreshToken: null, idToken: null },
});

function createAuth(databaseUrl: string, secret: string, baseURL: string) {
  return betterAuth({
    appName: "Anibase",
    secret,
    baseURL,
    database: drizzleAdapter(drizzle(databaseUrl, { schema }), {
      provider: "pg",
      schema,
    }),
    socialProviders: {
      discord: providerCredentials("discord"),
      google: providerCredentials("google"),
    },
    account: {
      updateAccountOnSignIn: false,
      accountLinking: {
        // Only affects connecting a login while signed in; many people use
        // different emails for Discord and Google. Signing in still matches
        // existing users by verified email only.
        allowDifferentEmails: true,
      },
    },
    // Pages can't refresh cookies while rendering, so sessions have a fixed life.
    session: { expiresIn: 30 * DAY, disableSessionRefresh: true },
    user: { deleteUser: { enabled: true } },
    databaseHooks: {
      account: {
        create: { before: withoutTokens },
        update: { before: withoutTokens },
      },
    },
    plugins: [nextCookies()], // Must stay last.
  });
}

let auth: ReturnType<typeof createAuth> | undefined;

/** Null until accounts are configured; browsing works without them. */
export function getAuth() {
  const { DATABASE_URL, BETTER_AUTH_SECRET, BETTER_AUTH_URL } = process.env;
  if (!DATABASE_URL || !BETTER_AUTH_SECRET || !BETTER_AUTH_URL) return null;
  return (auth ??= createAuth(
    DATABASE_URL,
    BETTER_AUTH_SECRET,
    BETTER_AUTH_URL,
  ));
}

export type CurrentUser = {
  id: string;
  name: string;
  email: string;
  image: string | null;
};

/** The signed-in user, or null. A database outage counts as signed out. */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const requestHeaders = await headers();
  try {
    const session = await getAuth()?.api.getSession({
      headers: requestHeaders,
    });
    if (!session) return null;
    const { id, name, email, image } = session.user;
    return { id, name, email, image: image ?? null };
  } catch (error) {
    console.error("Could not read the session", error);
    return null;
  }
});
