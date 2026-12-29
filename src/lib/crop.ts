export type Size = { width: number; height: number };

/** The shape of the photo in a passport, and the size uploads are saved in. */
export const PASSPORT_SIZE: Size = { width: 480, height: 640 };
/** The same for a character's gallery: twice as large as a card. */
export const CARD_SIZE: Size = { width: 450, height: 700 };

export const MAX_ZOOM = 4;

/** A part of a picture, in its own pixels. */
export type Area = Size & { x: number; y: number };
/** The middle of what's shown, from 0 to 1 of the picture. At 1, it just fits. */
export type Crop = { x: number; y: number; zoom: number };

export const CENTERED: Crop = { x: 0.5, y: 0.5, zoom: 1 };
/** Where faces usually are when a picture is too tall for its frame. */
export const AT_TOP: Crop = { x: 0.5, y: 0, zoom: 1 };

const clamp = (value: number, min: number, max: number) =>
  Math.min(Math.max(value, min), max);

/** The part that is shown, which never goes past the edges. */
export function cropArea(
  picture: Size,
  { x, y, zoom }: Crop,
  frame: Size = PASSPORT_SIZE,
): Area {
  const shape = frame.width / frame.height;
  const width = Math.min(picture.width, picture.height * shape) / zoom;
  const height = width / shape;
  return {
    x: clamp(x * picture.width - width / 2, 0, picture.width - width),
    y: clamp(y * picture.height - height / 2, 0, picture.height - height),
    width,
    height,
  };
}

/** What a round avatar shows of that: the middle, as wide as the photo. */
export const avatarArea = ({ x, y, width, height }: Area): Area => ({
  x,
  y: y + (height - width) / 2,
  width,
  height: width,
});

/** Moves the picture by parts of the frame, as far as its edges allow. */
export function moveCrop(
  picture: Size,
  crop: Crop,
  right: number,
  down: number,
  frame: Size = PASSPORT_SIZE,
): Crop {
  const { x, y, width, height } = cropArea(picture, crop, frame);
  const middle = {
    x: (x + width / 2 - right * width) / picture.width,
    y: (y + height / 2 - down * height) / picture.height,
    zoom: crop.zoom,
  };
  const moved = cropArea(picture, middle, frame);
  return {
    x: (moved.x + width / 2) / picture.width,
    y: (moved.y + height / 2) / picture.height,
    zoom: crop.zoom,
  };
}

/** Where to put the whole picture so that a frame shows only this part. */
export const placeIn = (picture: Size, area: Area) => ({
  width: `${(picture.width / area.width) * 100}%`,
  height: `${(picture.height / area.height) * 100}%`,
  left: `${(-area.x / area.width) * 100}%`,
  top: `${(-area.y / area.height) * 100}%`,
});
