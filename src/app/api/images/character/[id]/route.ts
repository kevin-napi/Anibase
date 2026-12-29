import { getDb } from "@/db";
import { isImageId } from "@/lib/forum";
import { getGalleryPicture } from "@/lib/gallery-data";
import { imageResponse } from "@/lib/image-response";

/** Serves a picture from a character's gallery. */
export async function GET(
  _request: Request,
  { params }: RouteContext<"/api/images/character/[id]">,
) {
  const { id } = await params;
  const picture = isImageId(id) && getDb() ? await getGalleryPicture(id) : null;
  return picture
    ? imageResponse(picture, true)
    : new Response("Not found", { status: 404 });
}
