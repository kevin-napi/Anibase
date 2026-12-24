import assert from "node:assert/strict";
import { test } from "node:test";
import imageLoader from "./image-loader.ts";

const at = (path: string) => (width: number) =>
  imageLoader({
    src: `https://s4.anilist.co/file/anilistcdn/${path}`,
    width,
  }).slice("https://s4.anilist.co/file/anilistcdn/".length);

test("covers come in three sizes", () => {
  const cover = at("media/anime/cover/large/bx1.jpg");
  assert.equal(cover(100), "media/anime/cover/small/bx1.jpg");
  assert.equal(cover(230), "media/anime/cover/medium/bx1.jpg");
  assert.equal(cover(460), "media/anime/cover/large/bx1.jpg");
  // Some never had a large one.
  const small = at("media/manga/cover/medium/b2.png");
  assert.equal(small(100), "media/manga/cover/small/b2.png");
  assert.equal(small(460), "media/manga/cover/medium/b2.png");
});

test("portraits come in two", () => {
  assert.equal(at("character/large/b1.png")(100), "character/medium/b1.png");
  assert.equal(at("staff/large/n1.jpg")(230), "staff/large/n1.jpg");
});

test("other pictures stay as they are", () => {
  assert.equal(at("media/anime/banner/1.jpg")(100), "media/anime/banner/1.jpg");
  const src = "https://cdn.discordapp.com/cover/large/1.png";
  assert.equal(imageLoader({ src, width: 100 }), src);
});

test("copies of pictures can't be made at /_next/image", async () => {
  const { default: config } = await import("../../next.config.ts");
  assert.equal(config.images?.loader, "custom");
});
