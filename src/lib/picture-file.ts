import "server-only";
import sharp from "sharp";
import { readImage } from "./image-file";
import { PASSPORT_SIZE, type Size } from "./crop";

/** Real pictures take 20 to 80 KB. */
export const MAX_PICTURE_BYTES = 150 * 1024;

/**
 * Makes a picture for a profile or gallery out of an uploaded file. Drawing it again proves that
 * it's a picture, and leaves out anything else in the file, such as where a
 * photo was taken. Null if it isn't a still picture, or if it isn't the size that
 * the site's own form sends: turning or resizing a tiny file that was made for it
 * can take a server's whole memory.
 */
export async function makePicture(
  file: Uint8Array,
  wanted = PASSPORT_SIZE,
): Promise<Buffer | null> {
  // Only what browsers send, so the library never opens rarer kinds of files.
  const info = readImage(file);
  if (!info || info.type === "image/gif" || !isSame(info, wanted)) return null;
  // Going through thousands of tiny frames takes many seconds.
  if (info.type === "image/webp" && isAnimated(file)) return null;
  try {
    const { data: pixels, info: size } = await sharp(file, {
      limitInputPixels: wanted.width * wanted.height,
      failOn: "error",
    })
      .flatten({ background: "white" })
      .toColorspace("srgb")
      .raw()
      .toBuffer({ resolveWithObject: true });
    // What it says at the start may not be true.
    if (!isSame(size, wanted)) return null;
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

const isSame = (one: Size, other: Size) =>
  one.width === other.width && one.height === other.height;

/** Without this mark, any frames in a WebP are ignored. */
const isAnimated = (webp: Uint8Array) =>
  // "VP8X", the only kind of header that has it.
  webp[15] === 0x58 && (webp[20] & 0x02) !== 0;
