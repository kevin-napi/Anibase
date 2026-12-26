import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { test } from "node:test";
import sharp from "sharp";
import { MAX_IMAGE_BYTES, readImage } from "./image-file";
import { makePicture, MAX_PICTURE_BYTES } from "./picture-file";

const plain = (width = 480, height = 640) =>
  sharp({
    create: { width, height, channels: 3, background: "#6fcbf6" },
  });

test("a picture comes out in one size and kind", async () => {
  for (const file of [
    await plain().webp().toBuffer(),
    await plain(1000, 300).jpeg().toBuffer(),
    await plain(1, 1).jpeg().toBuffer(),
  ]) {
    assert.deepEqual(readImage((await makePicture(file))!), {
      ...{ type: "image/webp", width: 480, height: 640 },
    });
  }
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

test("a photo that was taken sideways is turned", async () => {
  // Its left half is black. Turned clockwise, that's the top.
  const file = await sharp({
    create: { width: 640, height: 480, channels: 3, background: "white" },
  })
    .composite([
      {
        input: await sharp({
          create: { width: 320, height: 480, channels: 3, background: "black" },
        })
          .png()
          .toBuffer(),
        left: 0,
        top: 0,
      },
    ])
    .withMetadata({ orientation: 6 })
    .jpeg()
    .toBuffer();
  const pixels = await sharp((await makePicture(file))!)
    .removeAlpha()
    .raw()
    .toBuffer();
  const at = (x: number, y: number) => pixels[(y * 480 + x) * 3];
  assert.ok(at(240, 100) < 30 && at(240, 540) > 225);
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
  // Says it's 16 by 16 where readImage looks, but is much larger inside.
  const large = await plain(3000, 3000).webp().toBuffer();
  const header = Buffer.from("52494646000000005745425056503858", "hex");
  const size = Buffer.from("0a000000000000000f00000f0000", "hex");
  const file = Buffer.concat([header, size, large.subarray(12)]);
  file.writeUInt32LE(file.length - 8, 4);
  assert.equal(readImage(file)?.width, 16);
  assert.equal(await makePicture(file), null);
});

test("a moving WebP stands still", async () => {
  const frames = await sharp(
    Buffer.concat([
      await plain(48, 64).raw().toBuffer(),
      randomBytes(48 * 64 * 3),
    ]),
    { raw: { width: 48, height: 128, channels: 3, pageHeight: 64 } },
  )
    .webp({ loop: 0, delay: [100, 100] })
    .toBuffer();
  assert.equal((await sharp(frames).metadata()).pages, 2);
  const picture = await makePicture(frames);
  assert.equal((await sharp(picture!).metadata()).pages ?? 1, 1);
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
