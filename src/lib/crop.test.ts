import assert from "node:assert/strict";
import { test } from "node:test";
import {
  AT_TOP,
  avatarArea,
  CARD_SIZE,
  CENTERED,
  cropArea,
  MAX_ZOOM,
  moveCrop,
  placeIn,
} from "./crop.ts";

const WIDE = { width: 1000, height: 400 };
const TALL = { width: 300, height: 1000 };

test("a new picture fills the frame from the middle", () => {
  assert.deepEqual(cropArea(WIDE, CENTERED), {
    ...{ x: 350, y: 0, width: 300, height: 400 },
  });
  assert.deepEqual(cropArea(TALL, CENTERED), {
    ...{ x: 0, y: 300, width: 300, height: 400 },
  });
});

test("the frame never shows what's past the edges", () => {
  for (const picture of [WIDE, TALL, { width: 1, height: 1 }]) {
    for (const zoom of [1, 1.05, 2.35, MAX_ZOOM]) {
      for (const [right, down] of [
        ...[
          [9, 9],
          [-9, -9],
          [9, -9],
          [0.3, -0.2],
        ],
      ]) {
        const crop = moveCrop(picture, { ...CENTERED, zoom }, right, down);
        const { x, y, width, height } = cropArea(picture, crop);
        assert.ok(x >= 0 && y >= 0);
        assert.ok(x + width <= picture.width + 1e-9);
        assert.ok(y + height <= picture.height + 1e-9);
        assert.ok(Math.abs(width / height - 3 / 4) < 1e-9);
      }
    }
  }
});

test("dragging moves the picture along, and turns back at once at an edge", () => {
  const right = moveCrop(WIDE, CENTERED, 0.5, 0);
  assert.equal(cropArea(WIDE, right).x, 200);
  const atEdge = moveCrop(WIDE, CENTERED, 50, 0);
  assert.equal(cropArea(WIDE, atEdge).x, 0);
  const back = moveCrop(WIDE, atEdge, -0.1, 0);
  assert.ok(Math.abs(cropArea(WIDE, back).x - 30) < 1e-9);
});

test("a card has its own shape, and starts at the top", () => {
  const area = cropArea(TALL, AT_TOP, CARD_SIZE);
  assert.deepEqual([area.x, area.y, area.width], [0, 0, 300]);
  assert.ok(Math.abs(area.width / area.height - 225 / 350) < 1e-9);
  const down = moveCrop(TALL, AT_TOP, 0, -0.5, CARD_SIZE);
  const moved = cropArea(TALL, down, CARD_SIZE);
  assert.ok(Math.abs(moved.y - area.height / 2) < 1e-9);
});

test("the avatar is the middle of the photo", () => {
  const area = { x: 10, y: 20, width: 300, height: 400 };
  assert.deepEqual(avatarArea(area), {
    ...{ x: 10, y: 70, width: 300, height: 300 },
  });
});

test("the picture is placed so that the frame shows the part", () => {
  const area = { x: 250, y: 100, width: 150, height: 200 };
  assert.deepEqual(placeIn({ width: 1500, height: 400 }, area), {
    ...{ width: "1000%", height: "200%" },
    ...{ left: `${(-250 / 150) * 100}%`, top: "-50%" },
  });
});
