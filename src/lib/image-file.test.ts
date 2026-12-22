import assert from "node:assert/strict";
import { test } from "node:test";
import { MAX_IMAGE_BYTES, readImage } from "./image-file.ts";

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
