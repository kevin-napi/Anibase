import "server-only";
import sharp from "sharp";
import { readImage } from "./image-file";
import { PICTURE_HEIGHT, PICTURE_WIDTH } from "./crop";

/** Plenty for what the site's own form sends, and quick to refuse if larger. */
const MAX_PIXELS = 5_000_000;
/** Real pictures take 20 to 80 KB. */
export const MAX_PICTURE_BYTES = 150 * 1024;

/**
 * Makes a profile picture out of an uploaded file. Drawing it again proves that
 * it's a picture, and leaves out anything else in the file, such as where a
 * photo was taken. Null if it isn't a still picture.
 */
export async function makePicture(file: Uint8Array): Promise<Buffer | null> {
  // Only what browsers send, so the library never opens rarer kinds of files.
  const info = readImage(file);
  if (!info || info.type === "image/gif") return null;
  try {
    const { data: pixels, info: size } = await sharp(file, {
      limitInputPixels: MAX_PIXELS,
      failOn: "error",
    })
      .rotate() // The way the camera was held is only noted next to the picture.
      .resize(PICTURE_WIDTH, PICTURE_HEIGHT, { fit: "cover" })
      .toColorspace("srgb")
      .raw()
      .toBuffer({ resolveWithObject: true });
    const { width, height, channels } = size;
    for (const quality of [84, 60, 30]) {
      const picture = await sharp(pixels, { raw: { width, height, channels } })
        .webp({ quality })
        .toBuffer();
      if (picture.length <= MAX_PICTURE_BYTES) return picture;
    }
  } catch {
    // Broken, or not what it says it is.
  }
  return null;
}
