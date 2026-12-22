import { redirect } from "next/navigation";
import { getDb } from "@/db";
import { parseId } from "@/lib/format";
import { postHref } from "@/lib/forum";
import { findPost } from "@/lib/forum-data";

/** A lasting address for one post, whichever page it's on by now. */
export async function GET(
  _request: Request,
  { params }: RouteContext<"/forum/post/[id]">,
) {
  const id = parseId((await params).id);
  const place = id && getDb() ? await findPost(id) : null;
  redirect(id && place ? postHref(place.topicId, id, place.before) : "/forum");
}
