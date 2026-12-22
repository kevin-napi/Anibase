import assert from "node:assert/strict";
import { test } from "node:test";
import {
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
        favorite: ["1", "5", "1", "nope", "-3", "21", "20", "30", "40"],
        showList: "on",
      }),
    ),
    {
      handle: "spike_71",
      name: "Spike Spiegel",
      bio: "See you\n\nspace cowboy",
      picture: { from: "character", id: 1 },
      favorites: [1, 5, 21, 20, 30],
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
  for (const value of ["login", "initial", "character:40"]) {
    assert.equal(pictureValue(parsePicture(value)), value);
  }
  for (const bad of ["https://x.test/a.png", "character:0", null]) {
    assert.deepEqual(parsePicture(bad), { from: "initial" });
  }
});
