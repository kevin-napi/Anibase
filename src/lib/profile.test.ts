import assert from "node:assert/strict";
import { test } from "node:test";
import {
  FAVORITE_KINDS,
  isFavoriteKind,
  mergeFavorites,
  parseHandle,
  parsePicture,
  parseProfile,
  pictureValue,
  type Profile,
} from "./profile.ts";

function form(values: Record<string, string | string[]>) {
  const data = new FormData();
  for (const [name, value] of Object.entries(values)) {
    for (const item of [value].flat()) data.append(name, item);
  }
  return data;
}

test("a valid form becomes a profile", () => {
  assert.deepEqual(
    parseProfile(
      form({
        handle: " Spike_71 ",
        name: "Spike  Spiegel",
        bio: "See you\r\n\r\n\r\n\r\nspace cowboy",
        picture: "character:1",
        "favorite-anime": ["1", "5", "1", "no", "-3", "21", "20", "30", "40"],
        "favorite-voices": ["95011", "1e99", "0"],
        "favorite-before-anime": ["5", "7"],
        showList: "on",
      }),
    ),
    {
      handle: "spike_71",
      name: "Spike Spiegel",
      bio: "See you\n\nspace cowboy",
      picture: { from: "character", id: 1 },
      isNewPicture: true,
      favorites: {
        anime: [1, 5, 21, 20, 30],
        manga: [],
        characters: [],
        voices: [95011],
      },
      favoritesBefore: { anime: [5, 7], manga: [], characters: [], voices: [] },
      showList: true,
      showCollection: false,
    },
  );
});

test("bad and reserved usernames are refused", () => {
  for (const bad of ["ab", "a".repeat(21), "a b c", "é_é", "a/b", "", null]) {
    assert.equal(parseHandle(bad), null);
  }
  assert.ok("error" in parseProfile(form({ handle: "Admin" })));
  assert.ok("error" in parseProfile(form({})));
});

test("nobody can look like they run the site", () => {
  for (const name of [
    "Moderator",
    "M0DERAT0R",
    "Mod\u00e9rator",
    "\u041coderator", // With a Cyrillic letter.
    "m o d e r a t o r",
    "\uff2doderator",
    "Kevin (Mod)",
    "Anistub Team",
    "The_Admin",
    "Site admin",
    "Official",
    "Official Ann",
    "Anime Officials",
    "Admin1",
    "@Admin",
    "|Mod|",
    "Mod!",
    "TheAdmin",
    "Shasho Bot",
    "Staff Member",
    "Owner",
    "0wner",
    "Site Owner",
    "The Owner",
    "@Owner",
    "Owner!",
    "0wner!",
    "Owner1",
    "Owners",
    "$ite Owner",
    "7he Owner",
    "Support Team",
    "Anistub2",
    "Staff",
    "Support",
  ]) {
    assert.ok("error" in parseProfile(form({ handle: "spike", name })), name);
  }
  for (const name of [
    "Badminton fan",
    "Ani Stubbs",
    "Modi",
    "Officer Jenny",
    "Modest Mouse",
    "Kmod",
    "System of a Down",
    "Support main",
    "Cat owner",
    "Homeowner",
    "Owen",
    "Commodore 64",
    "Lil Nas",
    "\u3072\u304b\u308a",
    "\ud83d\ude00",
    "",
  ]) {
    assert.ok(
      !("error" in parseProfile(form({ handle: "spike", name }))),
      name,
    );
  }
  assert.ok("error" in parseProfile(form({ handle: "real_moderator" })));
});

test("text can't be too long or hide characters", () => {
  const parse = (values: Record<string, string>) =>
    parseProfile(form({ handle: "spike", ...values }));
  assert.ok("error" in parse({ bio: "x".repeat(301) }));
  assert.ok("error" in parse({ name: "x".repeat(31) }));
  const profile = parse({ name: "\u202eevil\u0000\u200b", bio: "a\tb" });
  assert.equal((profile as Profile).name, "evil");
  // No display name falls back to the username, never to a real name.
  assert.equal((parse({ name: "  " }) as Profile).name, "spike");
});

test("pictures survive a round trip and default to an initial", () => {
  for (const value of [
    "login",
    "initial",
    "character:40",
    "character:40:AAAAAAAAAAAAAAAAAAAAA_",
  ]) {
    assert.equal(pictureValue(parsePicture(value)), value);
  }
  for (const bad of [
    "https://x.test/a.png",
    "character:0",
    "character:40:x",
    "character:40:AAAAAAAAAAAAAAAAAAAAA_A",
    "character:40:",
    null,
  ]) {
    assert.deepEqual(parsePicture(bad), { from: "initial" });
  }
});

test("a form keeps favorites that changed elsewhere since it was opened", () => {
  // Nothing changed elsewhere: what's in the form counts, in its order.
  assert.deepEqual(mergeFavorites([1, 2], [2, 3], [1, 2]), [2, 3]);
  // Added and removed elsewhere, while the form didn't change.
  assert.deepEqual(mergeFavorites([1, 2], [1, 2], [2, 4]), [2, 4]);
  // Put in another order elsewhere, while the form didn't change.
  assert.deepEqual(mergeFavorites([1, 2, 3], [1, 2, 3], [3, 1, 2]), [3, 1, 2]);
  // Both at once.
  assert.deepEqual(mergeFavorites([1, 2], [3, 1, 2], [1, 4]), [3, 1, 4]);
  // The same one in both places.
  assert.deepEqual(mergeFavorites([], [7], [7]), [7]);
  // Never more than five.
  assert.deepEqual(mergeFavorites([], [1, 2, 3, 4], [8, 9]), [1, 2, 3, 4, 8]);
});

test("only the four kinds of favorites are accepted", () => {
  for (const kind of FAVORITE_KINDS) assert.ok(isFavoriteKind(kind));
  for (const kind of ["staff", "toString", "", null, undefined, ["anime"]]) {
    assert.ok(!isFavoriteKind(kind));
  }
});

test("uploaded pictures are only named by a proper id", () => {
  const id = "Ab3-_".padEnd(22, "x");
  assert.deepEqual(parsePicture(`upload:${id}`), { from: "upload", id });
  assert.equal(pictureValue({ from: "upload", id }), `upload:${id}`);
  for (const bad of [
    "upload:",
    `upload:${id}x`,
    `upload:${id}\n`,
    "upload:../../../../etc/passwd",
    `upload:https://x.test/${id}`.slice(0, 29),
  ]) {
    assert.deepEqual(parsePicture(bad), { from: "initial" }, bad);
  }
});

test("a form says whether the picture was changed", () => {
  const isNew = (picture: string, before: string) => {
    const profile = parseProfile(
      form({ handle: "ann", picture, "picture-before": before }),
    );
    return "isNewPicture" in profile && profile.isNewPicture;
  };
  assert.equal(isNew("login", "login"), false);
  assert.equal(isNew("initial", "login"), true);
});
