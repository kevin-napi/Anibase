export const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
/** Decoding anything larger could freeze a reader's phone. */
const MAX_SIDE = 5000;

export type ImageInfo = {
  type: "image/gif" | "image/jpeg" | "image/webp";
  width: number;
  height: number;
};

/**
 * Reads what an uploaded file really is from its first bytes, whatever its name
 * says. Null for anything but a GIF, JPEG or WebP of a sensible size.
 */
export function readImage(bytes: Uint8Array): ImageInfo | null {
  if (bytes.length < 30 || bytes.length > MAX_IMAGE_BYTES) return null;
  const info = readGif(bytes) ?? readWebp(bytes) ?? readJpeg(bytes);
  if (!info) return null;
  const { width, height } = info;
  const isSensible =
    width > 0 && height > 0 && width <= MAX_SIDE && height <= MAX_SIDE;
  return isSensible ? info : null;
}

const ascii = (bytes: Uint8Array, start: number, end: number) =>
  String.fromCharCode(...bytes.subarray(start, end));

const viewOf = (bytes: Uint8Array) =>
  new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

function readGif(bytes: Uint8Array): ImageInfo | null {
  if (!/^GIF8[79]a$/.test(ascii(bytes, 0, 6))) return null;
  const view = viewOf(bytes);
  return {
    type: "image/gif",
    width: view.getUint16(6, true),
    height: view.getUint16(8, true),
  };
}

function readWebp(bytes: Uint8Array): ImageInfo | null {
  if (ascii(bytes, 0, 4) !== "RIFF" || ascii(bytes, 8, 12) !== "WEBP") {
    return null;
  }
  const view = viewOf(bytes);
  const size = (width: number, height: number): ImageInfo => ({
    type: "image/webp",
    width,
    height,
  });
  switch (ascii(bytes, 12, 16)) {
    case "VP8 ":
      return size(
        view.getUint16(26, true) & 0x3fff,
        view.getUint16(28, true) & 0x3fff,
      );
    case "VP8L": {
      const bits = view.getUint32(21, true);
      return size((bits & 0x3fff) + 1, ((bits >> 14) & 0x3fff) + 1);
    }
    case "VP8X":
      return size(
        (view.getUint32(24, true) & 0xffffff) + 1,
        (view.getUint32(26, true) >>> 8) + 1,
      );
    default:
      return null;
  }
}

function readJpeg(bytes: Uint8Array): ImageInfo | null {
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
  const view = viewOf(bytes);
  let at = 2;
  while (at + 9 < bytes.length && bytes[at] === 0xff) {
    const marker = bytes[at + 1];
    // The frame header: C0 to CF, apart from three that mean something else.
    // Markers without a length, and padding, could hide the real frame header.
    if (
      marker <= 0x01 ||
      (marker >= 0xd0 && marker <= 0xd9) ||
      marker === 0xff
    ) {
      return null;
    }
    const isFrame =
      marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker);
    if (isFrame) {
      return {
        type: "image/jpeg",
        height: view.getUint16(at + 5),
        width: view.getUint16(at + 7),
      };
    }
    at += 2 + view.getUint16(at + 2);
  }
  return null;
}

/**
 * A GIF without what nobody sees: comments, where it was made, and anything
 * after its end. The browser already leaves such things out of other pictures.
 */
export function cleanGif(bytes: Uint8Array): Uint8Array<ArrayBuffer> {
  const kept: Uint8Array[] = [];
  /** How many bytes a color table takes, from the byte that describes it. */
  const colors = (flags: number) =>
    flags & 0x80 ? 3 * 2 ** ((flags & 7) + 1) : 0;
  /** Where the blocks that start here end: each says how long it is. */
  const endOf = (start: number) => {
    let at = start;
    while (bytes[at]) at += bytes[at] + 1;
    return at + 1;
  };
  let at = 13 + colors(bytes[10]);
  kept.push(bytes.subarray(0, at));
  while (at < bytes.length) {
    let end: number;
    let isSeen = true;
    if (bytes[at] === 0x2c) {
      end = endOf(at + 11 + colors(bytes[at + 9]));
    } else if (bytes[at] === 0x21) {
      end = endOf(at + 2);
      const label = bytes[at + 1];
      // How long a frame stays, or how often it all repeats.
      isSeen =
        (label === 0xf9 && bytes[at + 2] === 4 && end === at + 8) ||
        (label === 0xff &&
          bytes[at + 2] === 11 &&
          bytes[at + 14] === 3 &&
          end === at + 19 &&
          /^(NETSCAPE2\.0|ANIMEXTS1\.0)$/.test(ascii(bytes, at + 3, at + 14)));
    } else {
      break; // The end, or something broken: browsers stop here too.
    }
    if (isSeen) kept.push(bytes.subarray(at, end));
    at = end;
  }
  const size = kept.reduce((sum, part) => sum + part.length, 0);
  const clean = new Uint8Array(size + 1);
  let to = 0;
  for (const part of kept) {
    clean.set(part, to);
    to += part.length;
  }
  clean[size] = 0x3b;
  return clean;
}
