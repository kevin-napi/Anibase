/** The shape of the photo in a passport, and the size uploads are saved in. */
export const PICTURE_WIDTH = 480;
export const PICTURE_HEIGHT = 640;
const SHAPE = PICTURE_WIDTH / PICTURE_HEIGHT;

export const MAX_ZOOM = 4;

type Size = { width: number; height: number };
/** A part of a picture, in its own pixels. */
export type Area = Size & { x: number; y: number };
/** The middle of what's shown, from 0 to 1 of the picture. At 1, it just fits. */
export type Crop = { x: number; y: number; zoom: number };

export const CENTERED: Crop = { x: 0.5, y: 0.5, zoom: 1 };

const clamp = (value: number, min: number, max: number) =>
  Math.min(Math.max(value, min), max);

/** The part that is shown, which never goes past the edges. */
export function cropArea(picture: Size, { x, y, zoom }: Crop): Area {
  const width = Math.min(picture.width, picture.height * SHAPE) / zoom;
  const height = width / SHAPE;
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
): Crop {
  const { x, y, width, height } = cropArea(picture, crop);
  const moved = cropArea(picture, {
    x: (x + width / 2 - right * width) / picture.width,
    y: (y + height / 2 - down * height) / picture.height,
    zoom: crop.zoom,
  });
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
