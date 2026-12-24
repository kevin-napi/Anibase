export const PROVIDERS = ["discord", "google"] as const;
export type Provider = (typeof PROVIDERS)[number];

export const PROVIDER_LABELS: Record<Provider, string> = {
  discord: "Discord",
  google: "Google",
};

export function isProvider(value: unknown): value is Provider {
  return PROVIDERS.some((provider) => provider === value);
}

/** Explains the error codes Better Auth adds to the URL when a login fails. */
export function authErrorMessage(code: string): string {
  switch (code.toLowerCase()) {
    case "access_denied":
      return "Sign-in was cancelled.";
    case "email_not_found":
      return "That account has no email address. Add one there, then try again.";
    case "email_not_verified":
      return "Your email address there isn't verified yet. Verify it, then try again.";
    case "account_not_linked":
    case "unable_to_link_account":
      return "We couldn't connect that login. Check that its email address is verified, then try again. If you already have an Anistub account, sign in the way you did before.";
    case "account_already_linked_to_different_user":
      return "That login already belongs to another Anistub account.";
    case "session_not_fresh":
      return "For your security, sign out and back in, then try that again.";
    case "sign_out_failed":
      return "We couldn't sign you out everywhere. You may still be signed in on other devices, so please try again.";
    default:
      return "Something went wrong. Please try again.";
  }
}

/** Where to go after signing in. Only our own pages, never another site. */
export function safeReturnPath(value: unknown): string {
  return typeof value === "string" &&
    /^\/((anime|manga|character|voice-actor)\/\d+|list|list\/import|box|upcoming|friends|notifications|messages(\/[\w-]{1,64})?|forum(\/[a-z-]{1,30}(\/new)?|\/topic\/\d{1,10})?|u\/[a-z0-9_]{3,20})$/.test(
      value,
    )
    ? value
    : "/";
}
