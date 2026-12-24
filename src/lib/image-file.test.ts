import assert from "node:assert/strict";
import { test } from "node:test";
import { cleanGif, MAX_IMAGE_BYTES, readImage } from "./image-file.ts";

const file = (hex: string) => {
  const bytes = new Uint8Array(64);
  bytes.set(Buffer.from(hex.replaceAll(" ", ""), "hex"));
  return bytes;
};
const GIF = "474946383961";

test("reads the type and size of real images", () => {
  assert.deepEqual(readImage(file(`${GIF} 4001 f000`)), {
    type: "image/gif",
    width: 320,
    height: 240,
  });
  // An APP0 segment, then the frame header.
  const jpeg = "ffd8 ffe0 0004 0000 ffc0 0011 08 00f0 0140";
  assert.deepEqual(readImage(file(jpeg)), {
    type: "image/jpeg",
    width: 320,
    height: 240,
  });
  const webp = (rest: string) => `52494646 00000000 57454250 ${rest}`;
  const size = { type: "image/webp", width: 320, height: 240 };
  assert.deepEqual(
    readImage(file(webp("56503820 00000000 000000 9d012a 4001 f000"))),
    size,
  );
  assert.deepEqual(
    readImage(file(webp("56503858 0a000000 00000000 3f0100 ef0000"))),
    size,
  );
  // 319 | 239 << 14
  assert.deepEqual(
    readImage(file(webp("5650384c 00000000 2f 3fc13b00"))),
    size,
  );
});

test("refuses everything else", () => {
  assert.equal(
    readImage(Buffer.from("<svg onload=alert(1)>".padEnd(64))),
    null,
  );
  assert.equal(readImage(file("89504e470d0a1a0a")), null);
  assert.equal(readImage(file(`${GIF} ffff ffff`)), null);
  assert.equal(readImage(file(`${GIF} 0000 f000`)), null);
  assert.equal(readImage(new Uint8Array(3)), null);
  assert.equal(readImage(new Uint8Array(MAX_IMAGE_BYTES + 1)), null);
});

test("refuses JPEGs that hide their real size", () => {
  const frame = "ffc0 0011 08 0064 0064";
  assert.equal(readImage(file(`ffd8 ${frame}`))?.width, 100);
  for (const marker of ["01", "d0", "d8", "ff"]) {
    assert.equal(readImage(file(`ffd8 ff${marker} 0004 0000 ${frame}`)), null);
  }
});

test("GIFs lose what nobody sees, and still move", () => {
  const text = (value: string) => [...Buffer.from(value, "latin1")];
  const block = (value: string) => [value.length, ...text(value), 0];
  const start = [...text("GIF89a"), 1, 0, 1, 0, 0x80, 0, 0, 0, 0, 0, 9, 9, 9];
  const repeat = [0x21, 0xff, 11, ...text("NETSCAPE2.0"), 3, 1, 0, 0, 0];
  const timing = [0x21, 0xf9, 4, 0, 10, 0, 0, 0];
  const frame = [
    ...[0x2c, 0, 0, 0, 0, 1, 0, 1, 0, 0x80, 1, 1, 1, 2, 2, 2],
    ...[2, 2, 0x44, 1, 0],
  ];
  const seen = [...start, ...repeat, ...timing, ...frame];
  const dirty = [
    ...start,
    ...[0x21, 0xfe, ...block("MY SECRET")],
    ...repeat,
    ...[0x21, 0xff, 11, ...text("XMP DataXMP"), ...block("MY SECRET")],
    ...[0x21, 0xff, 11, ...text("NETSCAPE2.0"), ...block("MY SECRET")],
    ...timing,
    ...frame,
    ...[0x3b, ...text("MY SECRET")],
  ];
  const clean = [...cleanGif(Uint8Array.from(dirty))];
  assert.deepEqual(clean, [...seen, 0x3b]);
  assert.deepEqual([...cleanGif(Uint8Array.from(clean))], clean);
  // Cut off halfway, or broken: whatever is there still shows.
  assert.deepEqual([...cleanGif(Uint8Array.from(seen))], [...seen, 0x3b]);
  for (let length = 13; length < dirty.length; length++) {
    const cut = cleanGif(Uint8Array.from(dirty.slice(0, length)));
    assert.ok(cut.length <= length + 1);
    assert.equal(readImage(cut)?.type ?? "image/gif", "image/gif");
  }
});
