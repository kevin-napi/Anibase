import { getAuth } from "@/lib/auth";

async function handler(request: Request) {
  const auth = getAuth();
  if (!auth) return new Response("Accounts are not set up", { status: 503 });

  const response = await auth.handler(request);
  // People land on the callback straight from Discord or Google, so if the
  // provider is down, show them our sign-in page instead of a bare 500.
  if (response.status >= 500 && request.url.includes("/callback/")) {
    return new Response(null, {
      status: 302,
      headers: { Location: "/sign-in?error=unknown" },
    });
  }
  return response;
}

export { handler as GET, handler as POST };
