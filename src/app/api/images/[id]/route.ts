import { getDb } from "@/db";
import { getCurrentUser } from "@/lib/auth";
import { isImageId } from "@/lib/forum";
import { getImage } from "@/lib/image-data";
import { imageResponse } from "@/lib/image-response";
import { getKeptImage } from "@/lib/kept-data";
import { isModerator } from "@/lib/report-data";

const NOT_FOUND = () => new Response("Not found", { status: 404 });

/** From a post that was deleted while it had an open report. */
async function getKept(id: string) {
  const image = await getKeptImage(id);
  return image && { ...image, isRemoved: true };
}

/** Serves a picture from a forum post. */
export async function GET(
  _request: Request,
  { params }: RouteContext<"/api/images/[id]">,
) {
  const { id } = await params;
  if (!isImageId(id) || !getDb()) return NOT_FOUND();
  const image = (await getImage(id)) ?? (await getKept(id));
  if (!image) return NOT_FOUND();
  if (image.isRemoved) {
    const user = await getCurrentUser();
    if (!user || !(await isModerator(user.id))) return NOT_FOUND();
  }
  return imageResponse(image, !image.isRemoved);
}
