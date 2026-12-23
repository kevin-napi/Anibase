import { getCurrentUser } from "@/lib/auth";
import { countUnread, getLatest, markRead } from "@/lib/notification-data";

// For the bell. Not server actions, as those can also reload the page around
// it, and with that lose what someone is writing.

const PRIVATE = { headers: { "Cache-Control": "private, no-store" } };
const signedOut = () => new Response("Signed out", { status: 401 });

/** The latest news. */
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return signedOut();
  const [unread, notices] = await Promise.all([
    countUnread(user.id),
    getLatest(user.id),
  ]);
  return Response.json({ unread, notices }, PRIVATE);
}

/** Marks everything as read. */
export async function POST() {
  const user = await getCurrentUser();
  if (!user) return signedOut();
  await markRead(user.id);
  return new Response(null, { status: 204 });
}
