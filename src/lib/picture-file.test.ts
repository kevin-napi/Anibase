import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { test } from "node:test";
import sharp from "sharp";
import { CARD_SIZE } from "./crop";
import { MAX_IMAGE_BYTES, readImage } from "./image-file";
import { makePicture, MAX_PICTURE_BYTES } from "./picture-file";

/** In the size that the site's own form sends. */
const plain = (width = 480, height = 640) =>
  sharp({
    create: { width, height, channels: 3, background: "#6fcbf6" },
  });

test("a picture comes out in one size and kind", async () => {
  for (const file of [
    await plain().webp().toBuffer(),
    await plain().jpeg().toBuffer(),
    await plain().grayscale().jpeg().toBuffer(),
    await plain().toColorspace("cmyk").jpeg().toBuffer(),
  ]) {
    assert.deepEqual(readImage((await makePicture(file))!), {
      ...{ type: "image/webp", width: 480, height: 640 },
    });
  }
});

test("what's see-through becomes white, like in the preview", async () => {
  const clear = { r: 0, g: 0, b: 0, alpha: 0 };
  const file = await sharp({
    create: { width: 480, height: 640, channels: 4, background: clear },
  })
    .webp()
    .toBuffer();
  const picture = sharp((await makePicture(file))!);
  assert.equal((await picture.metadata()).hasAlpha, false);
  assert.ok((await picture.raw().toBuffer()).every((value) => value > 250));
});

test("where a photo was taken isn't kept, nor anything after it", async () => {
  const file = await plain()
    .withExif({
      IFD0: { Copyright: "MY SECRET" },
      IFD3: { GPSLatitudeRef: "N", GPSLatitude: "52/1 5/1 0/1" },
    })
    .jpeg()
    .toBuffer();
  assert.ok((await sharp(file).metadata()).exif);
  const picture = await makePicture(
    Buffer.concat([file, Buffer.from("<script>SECRET</script>")]),
  );
  const { exif, xmp, iptc, icc } = await sharp(picture!).metadata();
  assert.deepEqual([exif, xmp, iptc, icc], Array(4).fill(undefined));
  assert.doesNotMatch(picture!.toString("latin1"), /SECRET/);
});

test("cards have a size of their own", async () => {
  const card = await plain(450, 700).webp().toBuffer();
  assert.equal(await makePicture(card), null);
  const made = await makePicture(card, CARD_SIZE);
  assert.deepEqual(readImage(made!), { type: "image/webp", ...CARD_SIZE });
  const photo = await plain().webp().toBuffer();
  assert.equal(await makePicture(photo, CARD_SIZE), null);
});

test("only the size that the form sends is taken", async () => {
  // Turning and resizing the narrow ones took gigabytes of memory.
  for (const [width, height, orientation] of [
    [1, 5000, 6],
    [1, 5000, 3],
    [5000, 1, 6],
    [1, 1, 1],
    [640, 480, 6],
    [481, 640, 1],
    [960, 1280, 1],
  ]) {
    const file = await plain(width, height)
      .withMetadata({ orientation })
      .jpeg()
      .toBuffer();
    const name = `${width} by ${height}, ${orientation}`;
    assert.equal(await makePicture(file), null, name);
  }
});

test("whatever isn't a still picture is refused", async () => {
  const jpeg = await plain().jpeg().toBuffer();
  const noisy = await sharp(randomBytes(480 * 640 * 3), {
    raw: { width: 480, height: 640, channels: 3 },
  })
    .jpeg()
    .toBuffer();
  const files = {
    nothing: Buffer.alloc(0),
    text: Buffer.from("<script>alert(1)</script>".repeat(10)),
    svg: Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"><image href="file:///etc/passwd"/></svg>`,
    ),
    gif: await plain().gif().toBuffer(),
    png: await plain().png().toBuffer(),
    "a header without a picture": jpeg.subarray(0, 700),
    "half a picture": noisy.subarray(0, noisy.length / 2),
    "too many pixels": await plain(2500, 2500).jpeg().toBuffer(),
    "too many bytes": Buffer.concat([jpeg, Buffer.alloc(MAX_IMAGE_BYTES)]),
  };
  for (const [name, file] of Object.entries(files)) {
    assert.equal(await makePicture(file), null, name);
  }
});

test("a size in the header that isn't true doesn't help", async () => {
  // Says it's 480 by 640 where readImage looks, but isn't inside.
  const header = Buffer.from("52494646000000005745425056503858", "hex");
  const size = Buffer.from("0a00000000000000df01007f0200", "hex");
  for (const [width, height] of [
    [3000, 3000],
    [16, 16],
  ]) {
    const inside = await plain(width, height).webp().toBuffer();
    const file = Buffer.concat([header, size, inside.subarray(12)]);
    file.writeUInt32LE(file.length - 8, 4);
    assert.equal(readImage(file)?.height, 640);
    assert.equal(await makePicture(file), null, String(width));
  }
});

test("a moving WebP is refused, also with its mark taken off", async () => {
  const frames = await sharp(
    Buffer.concat([await plain().raw().toBuffer(), randomBytes(480 * 640 * 3)]),
    { raw: { width: 480, height: 1280, channels: 3, pageHeight: 640 } },
  )
    .webp({ loop: 0, delay: [100, 100] })
    .toBuffer();
  assert.equal((await sharp(frames).metadata()).pages, 2);
  assert.equal(await makePicture(frames), null);
  // Nothing is left to show then.
  frames[20] &= ~0x02;
  assert.equal(await makePicture(frames), null);
});

test("even noise stays small", async () => {
  const noise = await sharp(randomBytes(480 * 640 * 3), {
    raw: { width: 480, height: 640, channels: 3 },
  })
    .jpeg({ quality: 95 })
    .toBuffer();
  const picture = await makePicture(noise);
  assert.ok(picture && picture.length <= MAX_PICTURE_BYTES);
});
