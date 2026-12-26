"use server";

import { refresh } from "next/cache";
import { getCurrentUser } from "./auth";
import { banMessage } from "./ban";
import { getBan } from "./ban-data";
import { isImageId } from "./forum";
import { MAX_IMAGE_BYTES } from "./image-file";
import { isUserId } from "./messages";
import { saveUpload, startUpload } from "./picture-data";
import { makePicture } from "./picture-file";
import { getStaffRole } from "./report-data";
import { removePicture } from "./staff-data";

const SIGNED_OUT = { error: "You've been signed out. Sign in and try again." };
const BAD_REQUEST = {
  error: "That didn't work. Reload the page and try again.",
};

/** Takes a new picture for the profile of whoever is signed in. */
export async function uploadPicture(
  form: FormData,
): Promise<{ error?: string }> {
  const user = await getCurrentUser();
  if (!user) return SIGNED_OUT;
  const file = form instanceof FormData ? form.get("file") : null;
  if (!(file instanceof File)) return BAD_REQUEST;
  try {
    const ban = await getBan(user.id);
    if (ban) return { error: banMessage(ban) };
    if (file.size > MAX_IMAGE_BYTES) return { error: "That file is too big." };
    const refusal = await startUpload(user.id);
    if (refusal) return { error: refusal };
    const picture = await makePicture(Buffer.from(await file.arrayBuffer()));
    if (!picture) return { error: "That isn't a picture we can show." };
    // It may have been given while the picture was made.
    const newBan = await getBan(user.id);
    if (newBan) return { error: banMessage(newBan) };
    const error = await saveUpload(user.id, picture);
    if (error) return { error };
    refresh(); // The header shows it too.
    return {};
  } catch (error) {
    console.error("Could not save a profile picture", error);
    return { error: "That didn't save. Please try again." };
  }
}

/** For staff, about the picture they saw on someone's profile. */
export async function removeUploadedPicture(
  userId: string,
  pictureId: string,
): Promise<{ error?: string }> {
  const user = await getCurrentUser();
  if (!user) return SIGNED_OUT;
  if (!isUserId(userId) || !isImageId(pictureId)) return BAD_REQUEST;
  try {
    // Checked again with the removal, as that waits for its turn. Here too, so
    // nobody else makes others wait.
    if (!(await getStaffRole(user.id))) {
      return { error: "Only moderators can do that." };
    }
    const error = await removePicture(user.id, userId, pictureId);
    if (error) return { error };
    refresh();
    return {};
  } catch (error) {
    console.error("Could not remove a profile picture", error);
    return { error: "That didn't save. Please try again." };
  }
}
