import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { BADGES, badgeStates, type BadgeFacts } from "./badges.ts";

const nothing: BadgeFacts = {
  joinedAt: new Date("2030-01-01"),
  favoriteKinds: 0,
  reviews: 0,
  posts: 0,
  friends: 0,
  list: {
    episodes: 0,
    chapters: 0,
    animeCompleted: 0,
    mangaCompleted: 0,
    rated: 0,
  },
  collection: { longestStreak: 0, characters: 0, headliners: 0 },
};

const earned = (facts: BadgeFacts) =>
  badgeStates(facts)
    .filter(({ status }) => status === "earned")
    .map(({ badge }) => badge.id);

const list = (values: Partial<NonNullable<BadgeFacts["list"]>>) => ({
  ...nothing,
  list: { ...nothing.list!, ...values },
});
const collection = (
  values: Partial<NonNullable<BadgeFacts["collection"]>>,
) => ({
  ...nothing,
  collection: { ...nothing.collection!, ...values },
});

test("each badge is earned at its goal and not one before", () => {
  const day = (text: string) => ({ ...nothing, joinedAt: new Date(text) });
  const cases: [id: string, before: BadgeFacts, at: BadgeFacts][] = [
    [
      "packed",
      { ...nothing, favoriteKinds: 3 },
      { ...nothing, favoriteKinds: 4 },
    ],
    ["postcard", nothing, { ...nothing, posts: 1 }],
    ["first-stop", nothing, list({ animeCompleted: 1 })],
    ["first-stop", nothing, list({ mangaCompleted: 1 })],
    [
      "commuter",
      collection({ longestStreak: 6 }),
      collection({ longestStreak: 7 }),
    ],
    [
      "early-passenger",
      day("2027-12-22T00:00:00Z"),
      day("2027-12-21T23:59:59Z"),
    ],
    ["good-company", { ...nothing, friends: 4 }, { ...nothing, friends: 5 }],
    ["ticket-inspector", list({ rated: 49 }), list({ rated: 50 })],
    ["critic", { ...nothing, reviews: 9 }, { ...nothing, reviews: 10 }],
    [
      "souvenir-hunter",
      collection({ characters: 99 }),
      collection({ characters: 100 }),
    ],
    [
      "regular",
      collection({ longestStreak: 29 }),
      collection({ longestStreak: 30 }),
    ],
    ["bookworm", list({ chapters: 499 }), list({ chapters: 500 })],
    [
      "season-ticket",
      list({ animeCompleted: 99 }),
      list({ animeCompleted: 100 }),
    ],
    ["night-train", list({ episodes: 999 }), list({ episodes: 1000 })],
    ["first-class", nothing, collection({ headliners: 1 })],
  ];
  for (const [id, before, at] of cases) {
    assert.ok(!earned(before).includes(id), `${id} is too early`);
    assert.ok(earned(at).includes(id), `${id} is missing`);
  }
  // So that nobody forgets to test a new one.
  assert.deepEqual(
    new Set(cases.map(([id]) => id)),
    new Set(BADGES.map(({ id }) => id)),
  );
  assert.deepEqual(earned(nothing), []);
});

test("what's hidden looks the same whether it's earned or not", () => {
  const lots = { ...nothing, posts: 1, friends: 5 };
  const states = badgeStates({ ...lots, list: null, collection: null });
  for (const { badge, status, ...rest } of states) {
    assert.equal(status === "private", badge.from !== undefined, badge.id);
    if (status === "private") assert.deepEqual(rest, {});
  }
  const statuses = badgeStates({ ...lots, list: null });
  for (const { badge, status } of statuses) {
    assert.equal(status === "private", badge.from === "list", badge.id);
  }
});

test("badges that count what can be hidden say so", () => {
  const open = new Proxy(nothing, {
    get(facts, key) {
      assert.ok(key !== "list" && key !== "collection", String(key));
      return Reflect.get(facts, key);
    },
  });
  for (const badge of BADGES) if (!badge.from) badge.count(open);
});

test("badges show how far along someone is, in their own order", () => {
  const states = badgeStates(list({ episodes: 42 }));
  assert.deepEqual(
    states.map(({ badge }) => badge),
    BADGES,
  );
  const state = states.find(({ badge }) => badge.id === "night-train");
  assert.ok(state?.status === "open");
  assert.equal(state.progress, 42);
});

test("every badge has its own name and an ink that can be read", () => {
  assert.equal(new Set(BADGES.map(({ id }) => id)).size, BADGES.length);
  assert.equal(new Set(BADGES.map(({ name }) => name)).size, BADGES.length);

  const css = readFileSync(
    new URL("../app/globals.css", import.meta.url),
    "utf8",
  );
  const pair = (pattern: string) => {
    const found = new RegExp(
      `${pattern}: light-dark\\((#\\w{6}), (#\\w{6})\\)`,
    ).exec(css);
    assert.ok(found, pattern);
    return [found[1], found[2]];
  };
  const luminance = (color: string) => {
    const [r, g, b] = [1, 3, 5].map((i) => {
      const c = parseInt(color.slice(i, i + 2), 16) / 255;
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const panel = pair("--color-panel");
  for (const ink of new Set(BADGES.map((badge) => badge.ink))) {
    pair(`\\[data-ink="${ink}"\\] \\{\\s*--ink`).forEach((color, mode) => {
      const [dark, light] = [color, panel[mode]]
        .map(luminance)
        .sort((a, b) => a - b);
      assert.ok((light + 0.05) / (dark + 0.05) >= 4.5, `${ink} ${color}`);
    });
  }
});
