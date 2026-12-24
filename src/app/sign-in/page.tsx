import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AuthError } from "@/components/auth-error";
import { enabledProviders, getCurrentUser } from "@/lib/auth";
import { signIn } from "@/lib/auth-actions";
import { PROVIDER_LABELS, safeReturnPath } from "@/lib/providers";

export const metadata: Metadata = { title: "Sign in" };

export default function SignInPage({ searchParams }: PageProps<"/sign-in">) {
  return (
    <div className="mx-auto max-w-sm px-4 pt-20">
      <h1 className="font-display text-4xl font-extrabold">
        Sign in to Anistub
      </h1>
      <p className="mt-3 text-muted">
        New here? Signing in creates your account.
      </p>
      <Suspense>
        <SignInOptions searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function SignInOptions({
  searchParams,
}: Pick<PageProps<"/sign-in">, "searchParams">) {
  const { error, next } = await searchParams;
  if (await getCurrentUser())
    redirect(next ? safeReturnPath(next) : "/account");

  const providers = enabledProviders();
  return (
    <>
      <AuthError code={error} />
      {providers.length === 0 && (
        <p className="mt-6">Sign-in isn&apos;t available yet.</p>
      )}
      <form action={signIn} className="mt-6 grid gap-3">
        <input type="hidden" name="next" value={safeReturnPath(next)} />
        {providers.map((provider) => (
          <button
            key={provider}
            name="provider"
            value={provider}
            className="rounded-md bg-fg px-5 py-3 font-semibold text-page hover:bg-accent hover:text-ink"
          >
            Continue with {PROVIDER_LABELS[provider]}
          </button>
        ))}
      </form>
      {providers.length > 0 && (
        <p className="mt-5 text-sm text-muted">
          By signing in, you agree to our{" "}
          <Link
            href="/privacy#terms"
            className="underline hover:text-accent-ink"
          >
            terms
          </Link>
          . See also{" "}
          <Link href="/privacy" className="underline hover:text-accent-ink">
            what we keep about you
          </Link>
          .
        </p>
      )}
    </>
  );
}
