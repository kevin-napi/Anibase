import { getCurrentUser } from "@/lib/auth";
import { isRowId } from "@/lib/forum";
import { getMessages, markMessagesRead } from "@/lib/message-data";
import { isUserId } from "@/lib/messages";

// For an open conversation. Not server actions, for the same reason as in
// api/notifications. The id is the other person's; who's asking always comes
// from the session.

/**
 * Whoever is signed in, if the page was made for them (?viewer=). Someone else
 * may have signed in since, in another tab: their messages don't belong on it.
 */
async function getViewer(request: Request) {
  const user = await getCurrentUser();
  const viewer = new URL(request.url).searchParams.get("viewer");
  return user?.id === viewer ? user : null;
}

type Context = RouteContext<"/api/messages/[id]">;

const PRIVATE = { headers: { "Cache-Control": "private, no-store" } };
const signedOut = () => new Response("Signed out", { status: 401 });
const badRequest = () => new Response("Bad request", { status: 400 });

/** The latest messages, or the ones before a message with ?before=. */
export async function GET(request: Request, { params }: Context) {
  const user = await getViewer(request);
  if (!user) return signedOut();
  const { id } = await params;
  const asked = new URL(request.url).searchParams.get("before");
  const before = asked === null ? undefined : Number(asked);
  if (!isUserId(id) || (before !== undefined && !isRowId(before))) {
    return badRequest();
  }
  const page = await getMessages(user.id, id, before);
  return Response.json(page ?? { messages: [], hasOlder: false }, PRIVATE);
}

/** Marks everything up to a message as read, with ?upTo=. */
export async function POST(request: Request, { params }: Context) {
  const user = await getViewer(request);
  if (!user) return signedOut();
  const { id } = await params;
  const upTo = Number(new URL(request.url).searchParams.get("upTo"));
  if (!isUserId(id) || !isRowId(upTo)) return badRequest();
  await markMessagesRead(user.id, id, upTo);
  return new Response(null, { status: 204 });
}
