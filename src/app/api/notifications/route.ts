import { getCurrentUser } from "@/lib/auth";
import { clearMessageNotices } from "@/lib/message-data";
import { withCovers } from "@/lib/notice-covers";
import {
  countUnread,
  getLatest,
  markAiringsRead,
  markRead,
} from "@/lib/notification-data";

// For the bell. Not server actions, as those can also reload the page around
// it, and with that lose what someone is writing.

const PRIVATE = { headers: { "Cache-Control": "private, no-store" } };
const signedOut = () => new Response("Signed out", { status: 401 });

/** The latest news. */
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return signedOut();
  const now = new Date();
  const [unread, notices] = await Promise.all([
    countUnread(user.id),
    getLatest(user.id, now).then((latest) => withCovers(latest, now)),
  ]);
  return Response.json({ unread, notices }, PRIVATE);
}

/** Marks everything as read. */
export async function POST() {
  const user = await getCurrentUser();
  if (!user) return signedOut();
  await Promise.all([
    markRead(user.id),
    markAiringsRead(user.id),
    clearMessageNotices(user.id),
  ]);
  return new Response(null, { status: 204 });
}
