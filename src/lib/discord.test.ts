import assert from "node:assert/strict";
import { generateKeyPairSync, sign } from "node:crypto";
import { afterEach, mock, test } from "node:test";
import {
  answer,
  isFromDiscord,
  type EpisodeChannels,
  type Interaction,
  type LookUp,
} from "./discord.ts";
import { bestMatch, type LookedUp } from "./look-up.ts";
import {
  EPISODES_PER_MESSAGE,
  mediaCard,
  newEpisodes,
  readPress,
  ROLE_NAMES,
  roles,
  welcome,
} from "./shasho.ts";
import { isSigned, ticketPath } from "./ticket-picture.ts";

const EPISODE = {
  airing: {
    id: 1,
    title: { english: "Frieren", romaji: null },
    episode: 12,
    isFinale: false,
  },
  topicId: 3,
  picture: "https://anistub.test/ticket.png",
};
const channels = {
  save: mock.fn<EpisodeChannels["save"]>(async () => {}),
  remove: mock.fn<EpisodeChannels["remove"]>(async () => true),
  latest: mock.fn<EpisodeChannels["latest"]>(async () => EPISODE),
};
const FRIEREN: LookedUp = {
  id: 154587,
  title: { english: "Frieren: Beyond Journey's End", romaji: "Sousou" },
  synonyms: [],
  coverImage: { extraLarge: "https://s4.anilist.co/a.jpg", color: "#d6f1c9" },
  bannerImage: null,
  description: "An elf.<br>~!She dies!~ @everyone [a](https://x.test)",
  format: "TV",
  status: "FINISHED",
  episodes: 28,
  chapters: null,
  season: "FALL",
  seasonYear: 2023,
  startDate: { year: 2023, month: 9, day: 29 },
  averageScore: 91,
  genres: ["Adventure", "Drama"],
  nextAiringEpisode: null,
};
const lookUp = mock.fn<LookUp>(async () => FRIEREN);
const options = {
  site: "https://anistub.test",
  botToken: "secret",
  channels,
  lookUp,
};
const GUILD = "900";
const press = (custom_id: string, mine: string[] = []): Interaction => ({
  id: "1000",
  type: 3,
  application_id: "1",
  token: "reply-token",
  guild_id: GUILD,
  channel: { id: "5" },
  member: { user: { id: "7" }, roles: mine, permissions: "0" },
  data: { custom_id },
});
const command = (message: string, permissions = "32"): Interaction => ({
  ...press(""),
  type: 2,
  member: { user: { id: "7" }, roles: [], permissions },
  data: { name: "post", options: [{ name: "message", value: message }] },
});

type Call = { method: string; path: string; body: unknown; auth: string };

/** Stands in for Discord, and writes down what it's asked. */
function fakeDiscord(respond: (call: Call) => unknown = () => undefined) {
  const calls: Call[] = [];
  mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    const call = {
      method: init.method!,
      path: url.replace("https://discord.com/api/v10", ""),
      body: init.body ? JSON.parse(String(init.body)) : undefined,
      auth: new Headers(init.headers).get("authorization")!,
    };
    calls.push(call);
    const result = respond(call);
    if (result instanceof Response) return result;
    return result === undefined
      ? new Response(null, { status: 204 })
      : Response.json(result);
  });
  return calls;
}
afterEach(() => mock.restoreAll());

/** Every button in a message, by its label. */
function buttons(value: unknown): Record<string, string> {
  const found: Record<string, string> = {};
  JSON.stringify(value, (_, part) => {
    if (part?.type === 2) found[part.label] = part.custom_id ?? part.url;
    return part;
  });
  return found;
}

test("only takes requests that Discord signed just now", () => {
  const { publicKey, privateKey } = generateKeyPairSync("ed25519");
  const key = Buffer.from(
    publicKey.export({ format: "jwk" }).x!,
    "base64url",
  ).toString("hex");
  const now = 1_800_000_000_000;
  const signed = (body: string, seconds = now / 1000) =>
    new Headers({
      "x-signature-timestamp": String(seconds),
      "x-signature-ed25519": sign(
        null,
        Buffer.from(seconds + body),
        privateKey,
      ).toString("hex"),
    });
  assert.equal(isFromDiscord(key, signed("{}"), "{}", now), true);
  assert.equal(isFromDiscord(key, signed("{}"), "{} ", now), false);
  assert.equal(isFromDiscord(key, new Headers(), "{}", now), false);
  for (const [seconds, isFine] of [
    [-299, true],
    [-301, false],
    [600, false],
  ] as const) {
    const headers = signed("{}", now / 1000 + seconds);
    assert.equal(isFromDiscord(key, headers, "{}", now), isFine, `${seconds}`);
  }
  const other = generateKeyPairSync("ed25519").publicKey;
  const otherKey = Buffer.from(
    other.export({ format: "jwk" }).x!,
    "base64url",
  ).toString("hex");
  assert.equal(isFromDiscord(otherKey, signed("{}"), "{}", now), false);
});

test("answers a ping, and then teaches Discord the commands", async () => {
  const calls = fakeDiscord(() => []);
  const { body, later } = answer({ ...press(""), type: 1 }, options);
  assert.deepEqual(body, { type: 1 });
  assert.equal(calls.length, 0);
  await later!();
  assert.equal(calls[0].method, "PUT");
  assert.equal(calls[0].path, "/applications/1/commands");
  assert.equal(calls[0].auth, "Bot secret");
});

test("only people who manage the server can make it post", () => {
  const calls = fakeDiscord();
  const { body, later } = answer(command("welcome", "2048"), options);
  assert.equal(later, undefined);
  assert.match(JSON.stringify(body), /manage the server/);
  assert.equal(calls.length, 0);
  assert.equal(answer(command("secrets"), options).later, undefined);
});

const role = (
  id: string,
  name: string,
  permissions = "0",
  managed = false,
) => ({
  id,
  name,
  permissions,
  managed,
});
// Members can't do anything until they're Passengers, who can see and write.
const EVERYONE = role(GUILD, "@everyone");
const PASSENGER = role("11", "Passenger", String((1 << 10) | (1 << 11)));

test("posting makes the missing roles and keeps the others", async () => {
  let next = 100;
  const calls = fakeDiscord(({ method, path }) => {
    if (path !== `/guilds/${GUILD}/roles`) return {};
    return method === "GET" ? [EVERYONE, PASSENGER] : { id: String(next++) };
  });
  const { body, later } = answer(command("welcome"), options);
  // Discord may refuse other flags here.
  assert.deepEqual(body, { type: 5, data: { flags: 64 } });
  await later!();

  const made = calls.filter(
    ({ method, path }) => method === "POST" && path.endsWith("/roles"),
  );
  assert.deepEqual(
    made.map(({ body }) => body),
    ROLE_NAMES.slice(1).map((name) => ({
      name,
      permissions: "0",
      mentionable: false,
    })),
  );
  const posted = calls.find(({ path }) => path === "/channels/5/messages")!;
  assert.deepEqual(buttons(posted.body), {
    "Passenger rules": "rules:11",
    "How it works": "about:",
    "Pick your roles": "roles:100,101,102,103",
    "Open Anistub": options.site,
  });
  const last = calls.at(-1)!;
  assert.equal(last.path, "/webhooks/1/reply-token/messages/@original");
  assert.match(JSON.stringify(last.body), /Posted!/);
});

test("posts the rules and the roles, with the right buttons", async () => {
  const all = [EVERYONE, ...ROLE_NAMES.map((name, i) => role(`${i}`, name))];
  for (const [message, expected] of [
    ["rules", ["read:0"]],
    ["roles", ["toggle:1", "toggle:2", "toggle:3", "toggle:4"]],
  ] as const) {
    const calls = fakeDiscord(({ method }) => (method === "GET" ? all : {}));
    await answer(command(message), options).later!();
    const posted = calls.find(({ path }) => path === "/channels/5/messages")!;
    assert.deepEqual(Object.values(buttons(posted.body)), expected);
    mock.restoreAll();
  }
});

test("never hands out a role with power", async () => {
  const MANAGE_MESSAGES = String(1 << 13);
  for (const powerful of [
    role("11", "Passenger", "8"),
    role("11", "Passenger", MANAGE_MESSAGES),
    role("11", "Passenger", "0", true),
  ]) {
    for (const interaction of [command("welcome"), press("read:11")]) {
      const calls = fakeDiscord(({ method }) =>
        method === "GET" ? [EVERYONE, powerful] : {},
      );
      await answer(interaction, options).later!();
      assert.deepEqual(
        calls.map(({ method }) => method),
        ["GET", "PATCH"],
      );
      assert.match(JSON.stringify(calls[1].body), /more than I should/);
      mock.restoreAll();
    }
  }
});

test("says so when a role was deleted", async () => {
  const calls = fakeDiscord(({ method }) =>
    method === "GET" ? [EVERYONE] : {},
  );
  await answer(press("toggle:23"), options).later!();
  assert.match(JSON.stringify(calls.at(-1)!.body), /role is gone/);
});

test("does nothing outside of servers", () => {
  const { body, later } = answer(
    { ...press("toggle:23"), guild_id: undefined },
    options,
  );
  assert.equal(later, undefined);
  assert.match(JSON.stringify(body), /only work in servers/);
});

test("a button turns a role on, and off again", async () => {
  const id = buttons(roles(["21", "22", "23", "24"]))["Events"];
  assert.equal(id, "toggle:23");
  for (const [mine, method, says] of [
    [[], "PUT", /Done!/],
    [["23"], "DELETE", /no more news/],
  ] as const) {
    const calls = fakeDiscord((call) =>
      call.method === "GET" ? [EVERYONE, role("23", "Events")] : undefined,
    );
    await answer(press(id, [...mine]), options).later!();
    const change = calls.at(-2)!;
    assert.equal(change.method, method);
    assert.equal(change.path, `/guilds/${GUILD}/members/7/roles/23`);
    assert.match(JSON.stringify(calls.at(-1)!.body), says);
    mock.restoreAll();
  }
});

test("reading the rules gives the passenger role, and never takes it", async () => {
  const calls = fakeDiscord(({ method }) =>
    method === "GET" ? [EVERYONE, PASSENGER] : undefined,
  );
  await answer(press("read:11"), options).later!();
  assert.equal(calls[1].method, "PUT");
  assert.equal(answer(press("read:11", ["11"]), options).later, undefined);
});

test("says so when Discord refuses", async () => {
  mock.method(console, "error", () => {});
  for (const [status, says] of [
    [403, /Manage Roles/],
    [500, /delayed/],
  ] as const) {
    const calls = fakeDiscord(({ method }) =>
      method === "PUT"
        ? Response.json({ code: 50013 }, { status })
        : [EVERYONE, role("23", "Events")],
    );
    await answer(press("toggle:23"), options).later!();
    assert.match(JSON.stringify(calls.at(-1)!.body), says);
  }
});

test("button ids fit what Discord allows, and odd ones do nothing", () => {
  const id = "9".repeat(20);
  const pings = [id, id, id, id];
  const all = buttons(welcome(options.site, { passenger: id, pings }));
  for (const value of Object.values(all)) assert.ok(value.length <= 100);
  assert.deepEqual(readPress(all["Pick your roles"]), {
    action: "roles",
    pings,
  });
  for (const odd of ["", "toggle:", "toggle:1/../2", "read:x", "nope:1"]) {
    assert.equal(readPress(odd), null, odd);
  }
});

test("the address turns away anything Discord didn't sign", async () => {
  const { POST } = await import("../app/api/discord/route");
  const request = () =>
    new Request("https://anistub.test/api/discord", {
      method: "POST",
      body: '{"type":1}',
      headers: {
        "x-signature-timestamp": String(Math.floor(Date.now() / 1000)),
        "x-signature-ed25519": "00".repeat(64),
      },
    });
  assert.equal((await POST(request())).status, 503);
  const { publicKey } = generateKeyPairSync("ed25519");
  process.env.DISCORD_BOT_PUBLIC_KEY = Buffer.from(
    publicKey.export({ format: "jwk" }).x!,
    "base64url",
  ).toString("hex");
  process.env.DISCORD_BOT_TOKEN = "secret";
  assert.equal((await POST(request())).status, 401);
});

const episodes = (
  what: "start" | "stop" | "test",
  mine: number,
  theirs = "32",
) => ({
  ...command("", theirs),
  app_permissions: String(mine),
  data: { name: "episodes", options: [{ name: what }] },
});
const [VIEW, SEND, MENTION, ADMIN] = [1 << 10, 1 << 11, 1 << 17, 1 << 3];

test("/episodes start remembers the channel, if Shasho can post there", async () => {
  const all = [EVERYONE, ...ROLE_NAMES.map((name, i) => role(`${i}`, name))];
  for (const [mine, isSaved, says, saysNot] of [
    [VIEW | SEND | MENTION, true, /All set/, /One thing left/],
    [ADMIN, true, /All set/, /One thing left/],
    [VIEW | SEND, true, /One thing left/, /can't post/],
    [SEND, false, /turn on \*\*View Channel\*\*/, /All set/],
    [VIEW, false, /turn on \*\*Send Messages\*\*/, /All set/],
  ] as const) {
    channels.save.mock.resetCalls();
    const calls = fakeDiscord(({ method }) => (method === "GET" ? all : {}));
    await answer(episodes("start", mine), options).later!();
    assert.deepEqual(
      channels.save.mock.calls.map((call) => call.arguments),
      isSaved ? [[GUILD, "5", "1"]] : [],
    );
    const told = JSON.stringify(calls.at(-1)!.body);
    assert.match(told, says);
    assert.doesNotMatch(told, saysNot);
    mock.restoreAll();
  }
});

test("/episodes start and test want a normal channel", () => {
  for (const what of ["start", "test"] as const) {
    const { body, later } = answer(
      { ...episodes(what, ADMIN), channel: { id: "5", type: 11 } },
      options,
    );
    assert.equal(later, undefined);
    assert.match(JSON.stringify(body), /not in a thread/);
  }
});

test("/episodes test posts an example that notifies nobody", async () => {
  let calls = fakeDiscord(() => ({}));
  await answer(episodes("test", VIEW | SEND | MENTION), options).later!();
  assert.equal(calls[0].path, "/channels/5/messages");
  const sent = calls[0].body as ReturnType<typeof newEpisodes>;
  assert.deepEqual(sent.allowed_mentions, { parse: [] });
  assert.match(JSON.stringify(sent), /This is a test.*Frieren, episode 12/);
  assert.match(JSON.stringify(calls[1].body), /Posted a test/);

  mock.restoreAll();
  calls = fakeDiscord(() => ({}));
  await answer(episodes("test", VIEW), options).later!();
  channels.latest.mock.mockImplementationOnce(async () => undefined);
  await answer(episodes("test", ADMIN), options).later!();
  assert.deepEqual(
    calls.map(({ method }) => method),
    ["PATCH", "PATCH"],
  );
  assert.match(JSON.stringify(calls[0].body), /Send Messages/);
  assert.match(JSON.stringify(calls[1].body), /Nothing aired/);
});

test("ticket pictures only come with our signature", () => {
  const signature = ticketPath(1, 2, "secret").split("/").at(-1)!;
  assert.equal(isSigned(1, 2, signature, "secret"), true);
  assert.equal(isSigned(1, 3, signature, "secret"), false);
  assert.equal(isSigned(1, 2, signature, "other"), false);
  assert.equal(isSigned(1, 2, "", "secret"), false);
});

test("/episodes stop forgets the channel, and members can't use either", async () => {
  fakeDiscord();
  await answer(episodes("stop", VIEW), options).later!();
  assert.deepEqual(channels.remove.mock.calls[0].arguments, [GUILD]);
  for (const what of ["start", "stop", "test"] as const) {
    const { body, later } = answer(episodes(what, ADMIN, "2048"), options);
    assert.equal(later, undefined);
    assert.match(JSON.stringify(body), /manage the server/);
  }
});

test("an announcement fits what Discord allows, and only notifies its role", () => {
  const episode = {
    airing: {
      id: 1,
      title: { english: "*Oshi_no_Ko* <@&1>", romaji: null },
      episode: 12,
      isFinale: true,
    },
    topicId: 3,
    picture: "https://anistub.test/ticket.png",
  };
  const full = newEpisodes(
    options.site,
    Array.from({ length: EPISODES_PER_MESSAGE }, () => episode),
    "21",
  );
  let count = 0;
  JSON.stringify(full.components, (_, part) => {
    if (typeof part?.type === "number") count++;
    return part;
  });
  assert.ok(count <= 40, `${count}`);
  assert.deepEqual(full.allowed_mentions, { parse: [], roles: ["21"] });
  const told = JSON.stringify(full);
  assert.ok(told.includes("\\\\*Oshi\\\\_no\\\\_Ko\\\\*"));
  assert.ok(told.includes("\\\\<@&1\\\\>, the finale"));
  assert.match(told, /the finale, episode 12/);
  assert.deepEqual(buttons(full), {
    "Discuss and rate": `${options.site}/forum/topic/3`,
    "Add to my list": `${options.site}/anime/1`,
  });

  assert.equal(told.match(/ticket\.png/g)?.length, EPISODES_PER_MESSAGE);

  const quiet = newEpisodes(options.site, [
    { ...episode, topicId: undefined, picture: undefined },
  ]);
  assert.doesNotMatch(JSON.stringify(quiet), /"media"/);
  assert.deepEqual(quiet.allowed_mentions, { parse: [] });
  assert.deepEqual(Object.keys(buttons(quiet)), ["Add to my list"]);
});

const lookingUp = (name: string, title?: unknown): Interaction => ({
  ...command("", "0"),
  data: { name, options: [{ name: "title", value: title }] },
});

test("anyone can look up anime and manga, for everyone to see", async () => {
  for (const [kind, search] of [
    ["anime", "/search"],
    ["manga", "/manga/search"],
  ]) {
    lookUp.mock.resetCalls();
    const calls = fakeDiscord(() => ({}));
    const { body, later } = answer(lookingUp(kind, "  Frieren "), options);
    assert.deepEqual(body, { type: 5, data: {} });
    await later!();
    assert.deepEqual(lookUp.mock.calls[0].arguments, [kind, "Frieren"]);
    assert.equal(calls.length, 1);
    assert.equal(calls[0].path, "/webhooks/1/reply-token/messages/@original");
    const card = calls[0].body as ReturnType<typeof mediaCard>;
    assert.equal(card.flags & 64, 0);
    assert.deepEqual(card.allowed_mentions, { parse: [] });
    assert.deepEqual(buttons(card), {
      "Open on Anistub": `${options.site}/${kind}/154587`,
      "Not this one?": `${options.site}${search}?q=Frieren`,
    });
    mock.restoreAll();
  }
});

test("a lookup that can't work says so", async () => {
  mock.method(console, "error", () => {});
  lookUp.mock.resetCalls();
  for (const odd of [undefined, "", "  ", "a", 5, "\0"]) {
    const { body, later } = answer(lookingUp("anime", odd), options);
    assert.equal(later, undefined);
    assert.match(JSON.stringify(body), /a bit more/);
  }
  assert.equal(lookUp.mock.callCount(), 0);

  const calls = fakeDiscord(() => ({}));
  lookUp.mock.mockImplementationOnce(async () => null);
  await answer(lookingUp("manga", "zzqq"), options).later!();
  assert.match(JSON.stringify(calls[0].body), /can't find that manga/);
  lookUp.mock.mockImplementationOnce(async () => {
    throw new Error("AniList is busy");
  });
  await answer(lookingUp("manga", "zzqq"), options).later!();
  assert.match(JSON.stringify(calls[1].body), /delayed/);
  assert.doesNotMatch(JSON.stringify(calls[1].body), /busy/);
  // The answer began in public, so it can't be for one person any more.
  for (const { body } of calls) {
    assert.equal((body as { flags: number }).flags & 64, 0);
  }

  const outside = { ...lookingUp("anime", "Frieren"), guild_id: undefined };
  assert.equal(answer(outside, options).later, undefined);
});

test("a card says what's known, without spoilers or styling", () => {
  const card = (changes: Partial<LookedUp> = {}, q = "x") =>
    mediaCard(
      options.site,
      "anime",
      q,
      { ...FRIEREN, ...changes },
      1_800_000_000_000,
    );
  const told = JSON.stringify(card());
  assert.match(told, /TV · 28 episodes · Fall 2023 · Finished/);
  assert.match(told, /\*\*9\.1\*\* out of 10/);
  assert.match(told, /An elf\. @everyone a"/);
  assert.doesNotMatch(told, /dies|airs/);
  assert.equal(card().components[0].accent_color, 0xd6f1c9);

  const next = (airingAt: number) =>
    JSON.stringify(card({ nextAiringEpisode: { airingAt, episode: 5 } }));
  assert.match(next(1_800_000_060), /Episode 5\*\* airs <t:1800000060:R>/);
  assert.doesNotMatch(next(1_799_999_940), /airs/);

  const bare = card({
    coverImage: { extraLarge: null, color: null },
    description: null,
    format: null,
    status: null,
    episodes: null,
    season: null,
    seasonYear: null,
    startDate: { year: null, month: null, day: null },
    averageScore: null,
    genres: [],
  });
  assert.doesNotMatch(JSON.stringify(bare), /null|undefined|NaN|false/);

  const long = JSON.stringify(card({ description: "word ".repeat(2000) }));
  assert.ok(long.length < 2000);
  assert.match(long, /word\.\.\."/);
  // Discord refuses addresses over 512 characters.
  assert.deepEqual(Object.keys(buttons(card({}, "\u5b57".repeat(100)))), [
    "Open on Anistub",
  ]);
});

test("the exact title wins, then the most popular one", () => {
  const named = (english: string, ...synonyms: string[]) => ({
    title: { english, romaji: null },
    synonyms,
  });
  const other = named("Life in Another World");
  const exact = named("Another");
  const kaiju = named("Kaiju No. 8", "KN8");
  assert.equal(bestMatch("another", [other, exact]), exact);
  assert.equal(bestMatch("kaiju no 8", [other, kaiju]), kaiju);
  assert.equal(bestMatch("kn8", [other, kaiju]), kaiju);
  assert.equal(bestMatch("world", [other, exact]), other);
  const [season1, season2] = [named("K-ON!"), named("K-ON!!")];
  assert.equal(bestMatch("k-on!!", [season1, season2]), season2);
  assert.equal(bestMatch("k-on", [season1, season2]), season1);
  const [popular, obscure] = [named("BLAME!"), named("BLAME")];
  assert.equal(bestMatch("blame", [popular, obscure]), popular);
  const home = named("Home");
  assert.equal(bestMatch("home", [named("Heaven", "HOME"), home]), home);
  const pokemon = named("Pok\u00e9mon");
  assert.equal(bestMatch("pokemon", [other, pokemon]), pokemon);
  const [ha, ba] = [named("\u306f"), named("\u3070")];
  assert.equal(bestMatch("\u3070", [ha, ba]), ba);
  assert.equal(bestMatch("!!", [other, named("??")]), other);
  assert.equal(bestMatch("x", []), undefined);
});
