"use server";

import { refresh } from "next/cache";
import { getCharacter } from "./anilist";
import { getCurrentUser } from "./auth";
import { banMessage } from "./ban";
import { getBan } from "./ban-data";
import { CARD_SIZE } from "./crop";
import { isImageId } from "./forum";
import {
  removeGalleryPicture,
  saveGalleryPicture,
  savePictureChoice,
} from "./gallery-data";
import { MAX_IMAGE_BYTES } from "./image-file";
import { isMediaId } from "./list";
import { startUpload } from "./picture-data";
import { makePicture } from "./picture-file";

type Result = { error?: string };

const SIGNED_OUT = { error: "You've been signed out. Sign in and try again." };
const BAD_REQUEST = {
  error: "That didn't work. Reload the page and try again.",
};
const FAILED = { error: "That didn't save. Please try again." };

/** Adds one picture to a character's gallery. */
export async function addGalleryPicture(
  characterId: number,
  form: FormData,
): Promise<Result> {
  const user = await getCurrentUser();
  if (!user) return SIGNED_OUT;
  const file = form instanceof FormData ? form.get("file") : null;
  if (!isMediaId(characterId) || !(file instanceof File)) return BAD_REQUEST;
  try {
    const ban = await getBan(user.id);
    if (ban) return { error: banMessage(ban) };
    if (file.size > MAX_IMAGE_BYTES) return { error: "That file is too big." };
    const refusal = await startUpload(user.id, true);
    if (refusal) return { error: refusal };
    // The page just loaded the same, so this comes from the cache.
    if (!(await getCharacter(characterId))) return BAD_REQUEST;
    const picture = await makePicture(
      Buffer.from(await file.arrayBuffer()),
      CARD_SIZE,
    );
    if (!picture) return { error: "That isn't a picture we can show." };
    // It may have been given while the picture was made.
    const newBan = await getBan(user.id);
    if (newBan) return { error: banMessage(newBan) };
    const error = await saveGalleryPicture(user.id, characterId, picture);
    if (error) return { error };
    refresh();
    return {};
  } catch (error) {
    console.error("Could not add a picture to a gallery", error);
    return FAILED;
  }
}

/** For staff, and for whoever added it. */
export async function deleteGalleryPicture(id: string): Promise<Result> {
  const user = await getCurrentUser();
  if (!user) return SIGNED_OUT;
  if (!isImageId(id)) return BAD_REQUEST;
  try {
    const error = await removeGalleryPicture(user.id, id);
    if (error) return { error };
    refresh();
    return {};
  } catch (error) {
    console.error("Could not remove a picture from a gallery", error);
    return FAILED;
  }
}

/** Null is the picture from AniList. */
export async function chooseCharacterPicture(
  characterId: number,
  galleryId: string | null,
): Promise<Result> {
  const user = await getCurrentUser();
  if (!user) return SIGNED_OUT;
  if (
    !isMediaId(characterId) ||
    (galleryId !== null && !isImageId(galleryId))
  ) {
    return BAD_REQUEST;
  }
  try {
    const ban = await getBan(user.id);
    if (ban) return { error: banMessage(ban) };
    const error = await savePictureChoice(user.id, characterId, galleryId);
    if (error) return { error };
    refresh(); // The header shows it too.
    return {};
  } catch (error) {
    console.error("Could not change a profile picture", error);
    return FAILED;
  }
}
