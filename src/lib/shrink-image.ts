import { MAX_IMAGE_BYTES } from "./image-file";

const MAX_SIDE = 1600;

/**
 * Makes a picture small enough to upload. Drawing it again also drops what
 * cameras hide in photos, such as where they were taken. Null if the browser
 * can't open it or it stays too big.
 */
export async function shrinkImage(file: File): Promise<Blob | null> {
  // Drawing a GIF would stop it from moving.
  if (file.type === "image/gif") {
    return file.size <= MAX_IMAGE_BYTES ? file : null;
  }
  const bitmap = await createImageBitmap(file).catch(() => null);
  if (!bitmap) return null;
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext("2d")!;
  const draw = () =>
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const encode = (type: string, quality: number) =>
    new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, type, quality),
    );
  draw();
  for (const quality of [0.85, 0.6]) {
    const blob = await encode("image/webp", quality);
    // Browsers that can't make WebP hand back a PNG instead.
    if (blob?.type !== "image/webp") break;
    if (blob.size <= MAX_IMAGE_BYTES) return blob;
  }
  // JPEG has no transparency, so what's see-through becomes white.
  context.fillStyle = "white";
  context.fillRect(0, 0, canvas.width, canvas.height);
  draw();
  const blob = await encode("image/jpeg", 0.8);
  return blob && blob.size <= MAX_IMAGE_BYTES ? blob : null;
}
