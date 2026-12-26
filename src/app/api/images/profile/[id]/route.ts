import { getDb } from "@/db";
import { isImageId } from "@/lib/forum";
import { imageResponse } from "@/lib/image-response";
import { getUpload } from "@/lib/picture-data";

/** Serves a profile picture that someone uploaded. */
export async function GET(
  _request: Request,
  { params }: RouteContext<"/api/images/profile/[id]">,
) {
  const { id } = await params;
  const picture = isImageId(id) && getDb() ? await getUpload(id) : null;
  return picture
    ? imageResponse(picture, true)
    : new Response("Not found", { status: 404 });
}
