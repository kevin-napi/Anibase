import { PICTURE_HEIGHT, PICTURE_WIDTH, type Area } from "./crop";

/** What the picker offers. Others, like GIFs, would move or can't be drawn. */
export const PICTURE_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/avif",
];

/** Opens a picture from someone's device, or null if the browser can't. */
export async function openPicture(
  file: File,
): Promise<HTMLImageElement | null> {
  if (!PICTURE_TYPES.includes(file.type)) return null;
  const picture = new Image();
  picture.src = URL.createObjectURL(file);
  const isOpen = await picture.decode().then(
    () => picture.naturalWidth > 0 && picture.naturalHeight > 0,
    () => false,
  );
  if (isOpen) return picture;
  URL.revokeObjectURL(picture.src);
  return null;
}

/**
 * Draws the chosen part at the size it's saved in. The server does this once
 * more, but this way only that part is ever sent.
 */
export async function drawPicture(
  picture: HTMLImageElement,
  { x, y, width, height }: Area,
): Promise<Blob | null> {
  const canvas = document.createElement("canvas");
  canvas.width = PICTURE_WIDTH;
  canvas.height = PICTURE_HEIGHT;
  const context = canvas.getContext("2d");
  if (!context) return null;
  context.imageSmoothingQuality = "high";
  const draw = () =>
    context.drawImage(
      ...([picture, x, y, width, height] as const),
      ...([0, 0, PICTURE_WIDTH, PICTURE_HEIGHT] as const),
    );
  const encode = (type: string) =>
    new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, 0.92));
  draw();
  const webp = await encode("image/webp");
  // Browsers that can't make WebP hand back a PNG instead.
  if (webp?.type === "image/webp") return webp;
  // JPEG has no transparency, so what's see-through becomes white.
  context.fillStyle = "white";
  context.fillRect(0, 0, canvas.width, canvas.height);
  draw();
  return encode("image/jpeg");
}
