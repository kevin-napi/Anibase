import assert from "node:assert/strict";
import {
  after,
  afterEach,
  before,
  beforeEach,
  describe,
  mock,
  test,
} from "node:test";
import { setTimeout as sleep } from "node:timers/promises";
import { createTestDatabase, NEEDS_DATABASE } from "../../test/database";
import { answer, type Interaction, type Option } from "./discord";
import { boxDay } from "./loot";
import { GIFT_COMMAND, readGiftPress } from "./shasho-gifts";

// Everything from what Discord sends us to what's in the database.

const [ADMIN, ADMIN2, OWNER, MOD] = ["11", "12", "13", "14"];
const [ANN, STRANGER] = ["21", "99"];
const SERVER = "900";
const DAY = boxDay(new Date());

type Call = { method: string; path: string; body: Sent };
type Sent = {
  flags?: number;
  components?: unknown;
  type?: number;
  allowed_mentions?: object;
};

test("odd button ids do nothing", () => {
  assert.deepEqual(readGiftPress("gift:give:5:40"), {
    action: "give",
    logId: 5,
    characterId: 40,
  });
  assert.deepEqual(readGiftPress("gift:older:5"), {
    action: "older",
    before: 5,
    person: null,
  });
  for (const odd of [
    "gift:",
    "gift:give:5",
    "gift:give:x:1",
    "gift:give:1:9999999999",
    "gift:pick:1:2",
    "gift:nope:1",
    "gift:give:1:2:3",
  ]) {
    assert.equal(readGiftPress(odd), null, odd);
  }
});

describe("gifts", NEEDS_DATABASE, () => {
  let database: Awaited<ReturnType<typeof createTestDatabase>>;
  let lootData: typeof import("./loot-data");
  let passports: typeof import("./passport-data");
  let timetable: typeof import("./timetable");
  let calls: Call[] = [];
  /** What Discord refuses, by path. */
  let refuses: RegExp | null = null;
  let isAniListDown = false;
  let nextId = 5000;

  const query = async (text: string, values: unknown[] = []) =>
    (await database.pool.query(text, values)).rows;
  const count = async (table: string) =>
    (await query(`select 1 from ${table}`)).length;
  const results = async () =>
    (await query("select result from bot_log order by id")).map(
      ({ result }) => result,
    );

  before(async () => {
    database = await createTestDatabase();
    process.env.BETTER_AUTH_SECRET = "only for tests, only for tests, 32+";
    lootData = await import("./loot-data");
    passports = await import("./passport-data");
    timetable = await import("./timetable");
  });
  after(() => database?.drop());

  beforeEach(async () => {
    await query('truncate "user", ban, bot_log cascade');
    for (const id of [ADMIN, ADMIN2, OWNER, MOD, ANN]) {
      await query(
        `insert into "user" (id, name, email, email_verified)
         values ('u' || $1::text, 'x', $1 || '@test.invalid', true)`,
        [id],
      );
      await query(
        `insert into account (id, user_id, provider_id, account_id)
         values ($1, 'u' || $1::text, 'discord', $1)`,
        [id],
      );
    }
    await query(
      `insert into moderator (user_id, is_owner, is_admin) values
         ('u11', false, true), ('u12', false, true), ('u13', true, false), ('u14', false, false)`,
    );
    calls = [];
    refuses = null;
    isAniListDown = false;
    mock.method(console, "error", () => {});
    mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
      const body = init.body ? JSON.parse(String(init.body)) : undefined;
      if (!url.startsWith("https://discord.com")) return aniList(body);
      const path = url.replace("https://discord.com/api/v10", "");
      calls.push({ method: init.method!, path, body });
      if (refuses?.test(path)) {
        return Response.json({ code: 50007 }, { status: 403 });
      }
      if (path === "/users/@me/channels") return Response.json({ id: "700" });
      if (path.endsWith("/threads")) return Response.json({ id: "800" });
      return Response.json({});
    });
  });
  afterEach(() => mock.restoreAll());

  /** Characters 40 and 41 are both called Rei; 41 has no picture. */
  function aniList({
    variables,
  }: {
    variables: { ids?: number[]; page?: number; q?: string };
  }) {
    if (isAniListDown) return new Response("", { status: 500 });
    const character = (id: number) => ({
      id,
      favourites: id % 2 ? 1 : 50,
      name: { full: id < 50 ? `Rei *${id}*` : `Character ${id}` },
      image: { large: id === 41 ? null : "https://a.test/x.png" },
      media: {
        nodes: [{ title: { romaji: "Show", english: null }, isAdult: false }],
      },
      anime: { nodes: [] },
    });
    const { ids, page = 1, q } = variables;
    const all =
      ids ??
      (q
        ? /^rei/.test(q)
          ? [40, 41, 42]
          : []
        : Array.from({ length: 50 }, (_, i) => page * 1000 + i));
    return Response.json({
      data: {
        newest: { characters: [character(9999)] },
        last: { characters: [{ ...character(235), favourites: 235 }] },
        Page: {
          pageInfo: { hasNextPage: false },
          characters: all.map(character),
        },
      },
    });
  }

  const interaction = (
    from: string,
    type: number,
    data: Interaction["data"],
  ): Interaction => ({
    id: String(nextId++),
    type,
    application_id: "1",
    token: "reply-token",
    guild_id: SERVER,
    channel: { id: "5", type: 0 },
    member: { user: { id: from }, roles: [], permissions: "32" },
    data,
  });
  const command = (from: string, name: string, values: object) =>
    interaction(from, 2, {
      name: "gift",
      options: [
        {
          name,
          options: Object.entries(values).map(
            ([name, value]): Option => ({
              name,
              value,
            }),
          ),
        },
      ],
    });
  const boxes = (from: string, person: string, amount = 1, note = "") =>
    command(from, "boxes", { person, amount, note });
  const card = (from: string, person: string, rarity = "headliner") =>
    command(from, "card", { person, character: "Rei", rarity, note: "Hi" });
  const press = (from: string, custom_id: string, values?: string[]) =>
    interaction(from, 3, { custom_id, values });

  const options = {
    site: "https://anistub.test",
    botToken: "secret",
    channels: {
      save: async () => {},
      remove: async () => true,
      latest: async () => undefined,
    },
    lookUp: async () => null,
    gifts: { server: SERVER, load: () => import("./gift-data") },
  };
  /** Sends something, and returns what the person who did it sees. */
  async function send(
    it: Interaction,
    with_ = options as Parameters<typeof answer>[1],
  ) {
    const { body, later } = answer(it, with_);
    const before = calls.length;
    await later?.();
    const last = calls
      .slice(before)
      .findLast(({ path }) => path.endsWith("/@original"));
    return JSON.stringify(last?.body ?? body);
  }
  const buttonId = (told: string, action: string) =>
    new RegExp(`gift:${action}:[\\d:]+`).exec(told)![0];

  test("boxes arrive, and only the receiver hears about it", async () => {
    const it = boxes(ADMIN, ANN, 3, "Thanks\n*all* @everyone");
    // Hidden from the start: Discord can't hide it afterwards.
    assert.deepEqual(answer(it, options).body, {
      type: 5,
      data: { flags: 64 },
    });
    const told = await send(it);
    assert.match(told, /Gave \*\*3 gift boxes\*\* to <@21>/);
    assert.match(told, /private message/);
    assert.deepEqual(
      calls.map(({ method, path }) => `${method} ${path}`),
      [
        "POST /users/@me/channels",
        "POST /channels/700/messages",
        "PATCH /webhooks/1/reply-token/messages/@original",
      ],
    );
    assert.deepEqual(calls[0].body, { recipient_id: ANN });
    const news = JSON.stringify(calls[1].body);
    assert.match(news, /Anistub team/);
    assert.match(news, /Thanks \\\\\*all\\\\\* @everyone/);
    assert.doesNotMatch(news, /<@/); // Not who gave it.
    assert.deepEqual(calls[1].body.allowed_mentions, { parse: [] });
    assert.equal(calls[2].body.flags! & 64, 64);
    assert.deepEqual(
      await query("select user_id, amount, opened, note from gift"),
      [
        {
          user_id: "u21",
          amount: 3,
          opened: 0,
          note: "Thanks *all* @everyone",
        },
      ],
    );
    const [row] = await query(
      `select command, result, actor_discord_id, actor_user_id, receiver_discord_id,
         receiver_user_id, amount, channel_id, gift_id is not null as has_gift from bot_log`,
    );
    assert.deepEqual(row, {
      command: "gift boxes",
      result: "given",
      actor_discord_id: ADMIN,
      actor_user_id: "u11",
      receiver_discord_id: ANN,
      receiver_user_id: "u21",
      amount: 3,
      channel_id: "5",
      has_gift: true,
    });
  });

  test("closed private messages mean a private thread, never the channel", async () => {
    refuses = /^\/channels\/700\//;
    const it = boxes(ADMIN, ANN);
    it.channel = { id: "6", type: 11, parent_id: "5" };
    assert.match(await send(it), /private thread: <#800>/);
    const thread = calls.find(({ path }) => path.endsWith("/threads"))!;
    assert.equal(thread.path, "/channels/5/threads");
    assert.deepEqual(thread.body, {
      name: "A gift for you",
      type: 12,
      invitable: false,
    });
    assert.ok(
      calls.some(({ path }) => path === "/channels/800/thread-members/21"),
    );
    const sent = calls.find(({ path }) => path === "/channels/800/messages")!;
    assert.deepEqual(sent.body.allowed_mentions, { parse: [], users: [ANN] });

    // With neither, the admin hears that, and nothing goes public.
    calls = [];
    refuses = /^\/channels\//;
    assert.match(await send(boxes(ADMIN, ANN)), /couldn't tell them/);
    assert.equal(await count("gift"), 2);
  });

  test("a thread that nobody could be added to is taken away", async () => {
    refuses = /^\/channels\/700\/|thread-members/;
    assert.match(await send(boxes(ADMIN, ANN)), /couldn't tell them/);
    assert.ok(
      calls.some(
        ({ method, path }) => method === "DELETE" && path === "/channels/800",
      ),
    );
    assert.ok(!calls.some(({ path }) => path === "/channels/5/messages"));
  });

  test("refuses who shouldn't give or get anything, and logs it", async () => {
    // Neither managing the server nor being a moderator is enough.
    assert.match(await send(boxes(MOD, ANN)), /Only Anistub's admins/);
    assert.match(await send(card(MOD, ANN)), /Only Anistub's admins/);
    assert.match(await send(boxes(ANN, ADMIN)), /Only Anistub's admins/);
    assert.match(await send(card(STRANGER, ANN)), /Only Anistub's admins/);
    assert.match(await send(boxes(ADMIN, STRANGER)), /no Anistub account/);
    assert.match(await send(boxes(ADMIN, ADMIN)), /to yourself/);
    assert.match(await send(card(ADMIN, ADMIN)), /to yourself/);
    await query(
      "insert into ban (user_id, logins, reason) values ('u21', '{}', 'x')",
    );
    assert.match(await send(boxes(ADMIN, ANN)), /is banned/);
    assert.match(await send(card(OWNER, ANN)), /is banned/);
    assert.equal(await count("gift"), 0);
    assert.equal(await count("loot_character"), 0);
    assert.ok(calls.every(({ path }) => path.endsWith("/@original")));
    assert.deepEqual(await results(), [
      "not_admin",
      "not_admin",
      "not_admin",
      "not_admin",
      "no_account",
      "self",
      "self",
      "banned",
      "banned",
    ]);
  });

  const mute = (userId: string) =>
    query(
      `insert into ban (user_id, logins, reason, until, is_mute)
       values ($1, '{}', 'x', now() + interval '1 day', true)`,
      [userId],
    );

  test("muted admins give nothing, also not a card they looked up before", async () => {
    const told = await send(card(ADMIN, ANN));
    await mute("u11");
    calls = [];
    assert.match(await send(boxes(ADMIN, ANN)), /while you're muted/);
    assert.match(await send(card(ADMIN, ANN)), /while you're muted/);
    assert.match(
      await send(press(ADMIN, buttonId(told, "give"))),
      /while you're muted/,
    );
    assert.equal(await count("gift"), 0);
    assert.equal(await count("loot_character"), 0);
    assert.ok(calls.every(({ path }) => path.endsWith("/@original")));
    // The mute is theirs alone, and is what others hear it called.
    assert.match(await send(boxes(ADMIN2, ADMIN)), /is muted/);
    assert.match(await send(boxes(ADMIN2, ANN)), /Gave/);
    assert.match(await send(command(ADMIN, "log", {})), /they're muted/);
  });

  test("admins who are muted while their card is looked up don't give it", async () => {
    const told = await send(card(ADMIN, ANN));
    const lookUp = globalThis.fetch;
    let isMuted = false;
    mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
      if (url.includes("anilist") && !isMuted) {
        isMuted = true;
        await sleep(200); // Until the first look at mutes, at the same time, is over.
        await mute("u11");
      }
      return lookUp(url, init);
    });
    assert.match(
      await send(press(ADMIN, buttonId(told, "give"))),
      /while you're muted/,
    );
    assert.ok(isMuted);
    assert.equal(await count("loot_character"), 0);
    await query("update ban set until = now() - interval '1 minute'");
    assert.match(await send(boxes(ADMIN, ANN)), /Gave/);
  });

  test("Shasho posts nothing for someone who's muted on the site", async () => {
    const welcome = (from: string) =>
      interaction(from, 2, {
        name: "post",
        options: [{ name: "message", value: "welcome" }],
      });
    const episodes = (from: string) =>
      interaction(from, 2, { name: "episodes", options: [{ name: "stop" }] });
    assert.match(await send(episodes(MOD)), /no more new episodes/);
    const { saveMute } = await import("./ban-data");
    const until = new Date(Date.now() + 60_000);
    await saveMute("u13", "u14", { reason: "x", until });
    assert.match(await send(episodes(MOD)), /while you're muted/);
    // Taking that login off the account doesn't help.
    await query("delete from account where user_id = 'u14'");
    assert.match(await send(episodes(MOD)), /while you're muted/);
    calls = [];
    assert.match(await send(welcome(MOD)), /while you're muted/);
    assert.ok(calls.every(({ path }) => path.endsWith("/@original")));
    assert.deepEqual(await results(), [
      "used",
      "not_allowed",
      "not_allowed",
      "not_allowed",
    ]);
    assert.match(await send(episodes(STRANGER)), /no more new episodes/);
    // Other servers are none of our business.
    const elsewhere = { ...episodes(MOD), guild_id: "901" };
    assert.match(await send(elsewhere), /no more new episodes/);
    assert.equal(await count("bot_log"), 5);
  });

  test("a Google login with the same id isn't a Discord account", async () => {
    await query("update account set provider_id = 'google' where id = '11'");
    assert.match(await send(boxes(ADMIN, ANN)), /Only Anistub's admins/);
  });

  test("only works in our own server, and with numbers that make sense", async () => {
    const other = { ...boxes(ADMIN, ANN), guild_id: "901" };
    assert.match(await send(other), /own server/);
    assert.match(
      await send(boxes(ADMIN, ANN), { ...options, gifts: undefined }),
      /own server/,
    );
    for (const amount of [0, -1, 11, 1.5, "x"]) {
      const it = boxes(ADMIN, ANN, amount as number);
      assert.match(await send(it), /missing/, `${amount}`);
    }
    assert.match(await send(boxes(ADMIN, "1/../2")), /missing/);
    assert.match(await send(card(ADMIN, ANN, "legendary")), /missing/);
    assert.equal(await count("bot_log"), 0);
  });

  test("ten boxes and five cards a day, also all at once", async () => {
    await Promise.all(
      Array.from({ length: 5 }, () => send(boxes(ADMIN, ANN, 3))),
    );
    assert.equal(await count("gift"), 3);
    assert.match(await send(boxes(ADMIN, ANN, 2)), /have 1 left/);
    await send(boxes(ADMIN, ANN, 1));
    assert.equal(await count("gift"), 4);
    // Another admin has their own, and cards count separately.
    await send(boxes(ADMIN2, ANN, 10));
    assert.equal(await count("gift"), 5);

    // Looked up before, given all at once.
    const previews = [];
    for (let i = 0; i < 7; i++) previews.push(await send(card(ADMIN, ANN)));
    await Promise.all(
      previews.map((told) => send(press(ADMIN, buttonId(told, "give")))),
    );
    assert.equal(await count("loot_character"), 5);
    assert.match(await send(card(ADMIN, ANN)), /5 cards a day/);

    await query(
      "update bot_log set created_at = created_at - interval '1 day'",
    );
    await send(boxes(ADMIN, ANN, 10));
    assert.equal(await count("gift"), 6);
  });

  test("a card counts for the day it's given on", async () => {
    const told = await send(card(ADMIN, ANN));
    await query(
      "update bot_log set created_at = now() - interval '10 minutes'",
    );
    await send(press(ADMIN, buttonId(told, "give")));
    const [row] = await query(
      "select created_at > now() - interval '1 minute' as is_new from bot_log",
    );
    assert.deepEqual(row, { is_new: true });
  });

  test("the owner has no limits, and may try it on themselves", async () => {
    await send(boxes(OWNER, OWNER, 10));
    await send(boxes(OWNER, OWNER, 10));
    assert.equal(await count("gift where user_id = 'u13'"), 2);
  });

  test("the same request only counts once", async () => {
    const it = boxes(ADMIN, ANN, 2);
    await Promise.all([send(it), send(it), send(it)]);
    assert.equal(await count("gift"), 1);
    assert.equal(await count("bot_log"), 1);
    assert.equal(calls.filter(({ path }) => /700/.test(path)).length, 1);
  });

  test("a card is shown first, and then given once", async () => {
    const told = await send(card(ADMIN, ANN));
    assert.match(told, /Rei \\\\\*40\\\\\*/);
    assert.match(told, /Someone else with that name/);
    assert.doesNotMatch(told, /41/); // Without a picture, there's no card.
    assert.equal(await count("loot_character"), 0);

    const other = await send(press(ADMIN, buttonId(told, "pick"), ["42"]));
    const id = buttonId(other, "give");
    assert.match(id, /:42$/);
    const give = press(ADMIN, id);
    assert.deepEqual(answer(give, options).body, { type: 6 });
    calls = [];
    await Promise.all([send(give), send(press(ADMIN, id))]);
    await send(press(ADMIN, id));
    assert.deepEqual(
      await query(
        "select user_id, slot, character_id, rarity, trade, is_picked from loot_character",
      ),
      [
        {
          user_id: "u21",
          slot: 0,
          character_id: 42,
          rarity: "headliner",
          trade: 1,
          is_picked: true,
        },
      ],
    );
    assert.equal(calls.filter(({ path }) => /700/.test(path)).length, 1);
    assert.deepEqual(
      await query("select result, character, character_id from bot_log"),
      [{ result: "given", character: "Rei *42*", character_id: 42 }],
    );
  });

  test("nobody else's card, no old one, and no made-up character", async () => {
    const id = buttonId(await send(card(ADMIN, ANN)), "give");
    assert.match(await send(press(ADMIN2, id)), /too long/);
    assert.match(
      await send(press(ADMIN, id.replace(/\d+$/, "41"))),
      /Nothing was given/,
    );
    isAniListDown = true;
    assert.match(
      await send(press(ADMIN, id.replace(/\d+$/, "777"))),
      /Nothing was given/,
    );
    isAniListDown = false;
    await query(
      "update bot_log set created_at = now() - interval '16 minutes'",
    );
    assert.match(await send(press(ADMIN, id)), /too long/);
    assert.match(await send(press(ADMIN, "gift:give:1")), /too long/);
    assert.match(await send(press(ADMIN, "gift:cancel")), /nothing was given/);
    assert.equal(await count("loot_character"), 0);
  });

  test("an admin who's one no more can't give what they looked up", async () => {
    const id = buttonId(await send(card(ADMIN, ANN)), "give");
    await query("update moderator set is_admin = false where user_id = 'u11'");
    assert.match(await send(press(ADMIN, id)), /Only Anistub's admins/);
    assert.deepEqual(await results(), ["not_admin"]);
    assert.equal(await count("loot_character"), 0);
  });

  test("a name that nobody has says so", async () => {
    const it = command(ADMIN, "card", {
      person: ANN,
      character: "zzqq",
      rarity: "balcony",
    });
    assert.match(await send(it), /can't find that character/);
  });

  test("a gift box opens once, and leaves the daily box and streak alone", async () => {
    await send(boxes(ADMIN, ANN, 2));
    const next = (await lootData.getNextGiftBox("u21"))!;
    assert.deepEqual([next.box, next.amount], [1, 2]);
    const open = (box: number, user = "u21") =>
      lootData.openGiftBox(user, DAY, next.giftId, box);

    assert.equal(await open(2), null); // One after the other.
    assert.equal(await open(1, "u12"), null);
    isAniListDown = true;
    await assert.rejects(open(1));
    isAniListDown = false;
    assert.equal((await lootData.getNextGiftBox("u21"))?.box, 1);

    const tabs = await Promise.all([1, 1, 1, 1].map((box) => open(box)));
    const ids = tabs.map((cards) => cards!.map(({ id }) => id));
    assert.equal(ids[0].length, 10);
    for (const other of ids) assert.deepEqual(other, ids[0]);
    assert.equal(await count("loot_character"), 10);
    assert.equal((await lootData.getNextGiftBox("u21"))?.box, 2);

    assert.equal(await lootData.hasOpenedBox("u21", DAY), false);
    assert.equal(await lootData.getBox("u21", DAY), null);
    assert.equal((await lootData.getStreak("u21", DAY)).length, 0);

    // The daily box and the second gift box, at the same time.
    await Promise.all([lootData.openBox("u21", DAY), open(2)]);
    assert.equal((await lootData.getBox("u21", DAY))?.length, 10);
    assert.equal(await lootData.hasOpenedBox("u21", DAY), true);
    assert.equal((await lootData.getStreak("u21", DAY)).length, 1);
    assert.equal(await count("loot_character"), 30);
    assert.equal(await lootData.getNextGiftBox("u21"), null);
    assert.equal(await open(3), null);
    assert.deepEqual(
      (await open(1))!.map(({ id }) => id),
      ids[0],
    );
  });

  test("gifts can be traded in, once the daily box is open", async () => {
    await send(boxes(ADMIN, ANN));
    const { giftId } = (await lootData.getNextGiftBox("u21"))!;
    await lootData.openGiftBox("u21", DAY, giftId, 1);
    const cards = Array.from({ length: 10 }, (_, slot) => ({ day: DAY, slot }));
    assert.deepEqual(await lootData.tradeCards("u21", DAY, cards), {
      refused: "box unopened",
    });
    await lootData.openBox("u21", DAY);
    assert.ok("cards" in (await lootData.tradeCards("u21", DAY, cards)));
    assert.equal(await count("loot_character where traded_at is null"), 15);
    // Opened again, it still shows what was in it.
    const again = await lootData.openGiftBox("u21", DAY, giftId, 1);
    assert.equal(again?.length, 10);
  });

  test("a picked headliner counts as found, but not as luck", async () => {
    await query(
      "insert into profile (user_id, handle, name) values ('u21', 'ann', 'Ann')",
    );
    await send(press(ADMIN, buttonId(await send(card(ADMIN, ANN)), "give")));
    const { getProfileByHandle } = await import("./profile-data");
    const facts = async () => {
      const owner = (await getProfileByHandle("ann"))!;
      return (await passports.getBadgeFacts(owner, "everyone")).collection;
    };
    assert.deepEqual(await facts(), {
      longestStreak: 0,
      characters: 1,
      headliners: 0,
    });
    assert.deepEqual(await lootData.getPullCounts("u21"), {});
    assert.deepEqual(await lootData.getCollectionCounts("u21"), {
      headliner: 1,
    });
    await query("update loot_character set is_picked = false");
    assert.equal((await facts())?.headliners, 1);
  });

  test("the log is for admins, and has pages", async () => {
    for (let i = 0; i < 6; i++) await send(boxes(ADMIN, ANN, 1, `n${i}`));
    await send(boxes(ADMIN2, ADMIN2));
    await send(card(ADMIN, ANN)); // Only looked at.
    const { giftId } = (await lootData.getNextGiftBox("u21"))!;
    await lootData.openGiftBox("u21", DAY, giftId, 1);

    const told = await send(command(ADMIN2, "log", {}));
    assert.match(told, /tried to give <@12>.*Refused: it was for themselves/);
    assert.match(told, /<@11> gave <@21> \*\*1 gift box\*\*, 0 opened/);
    assert.match(told, /n5.*n4.*n3.*n2/);
    assert.doesNotMatch(told, /n1|Rei/);
    const older = await send(press(ADMIN2, buttonId(told, "older")));
    assert.match(older, /n1.*n0/);
    assert.match(older, /1 opened/);
    assert.doesNotMatch(older, /n2|gift:older/);

    const about = await send(command(ADMIN2, "log", { person: ANN }));
    assert.doesNotMatch(about, /themselves/);
    assert.match(buttonId(about, "older"), /:21$/);

    for (const who of [ANN, MOD]) {
      assert.match(await send(command(who, "log", {})), /Only Anistub's/);
    }
    assert.match(
      await send(press(ANN, buttonId(told, "older"))),
      /Only Anistub's/,
    );
    assert.equal((await results()).at(-1), "not_admin");
  });

  test("logs /post and /episodes before they run, also refused ones", async () => {
    const stop = interaction(ADMIN, 2, {
      name: "episodes",
      options: [{ name: "stop" }],
    });
    await send(stop);
    const post = interaction(STRANGER, 2, {
      name: "post",
      options: [{ name: "message", value: "rules" }],
    });
    post.member!.permissions = "0";
    assert.match(await send(post), /manage the server/);
    await send({ ...stop, id: "other", guild_id: "901" }); // Not ours.
    assert.deepEqual(
      await query(
        "select command, result, actor_discord_id, actor_user_id from bot_log order by id",
      ),
      [
        {
          command: "episodes stop",
          result: "used",
          actor_discord_id: ADMIN,
          actor_user_id: "u11",
        },
        {
          command: "post rules",
          result: "not_allowed",
          actor_discord_id: STRANGER,
          actor_user_id: null,
        },
      ],
    );
    assert.match(
      await send(command(ADMIN, "log", {})),
      /tried `\/post rules`.*Refused: not allowed.*used `\/episodes stop`/,
    );

    // What can't be written down doesn't happen.
    const remove = mock.fn(async () => true);
    await send(
      { ...stop, id: "broken" },
      {
        ...options,
        channels: { ...options.channels, remove },
        gifts: {
          server: SERVER,
          load: async () => {
            throw new Error("No database");
          },
        },
      },
    );
    assert.equal(remove.mock.callCount(), 0);
  });

  test("the log outlasts accounts, for a year", async () => {
    // Someone who's in it twice can leave too.
    await send(boxes(OWNER, OWNER));
    await query(`delete from "user" where id = 'u13'`);
    assert.equal(await count("bot_log"), 1);
    await query("delete from bot_log");

    await send(boxes(ADMIN, ANN));
    await query(`delete from "user" where id in ('u11', 'u21')`);
    assert.equal(await count("gift"), 0);
    assert.deepEqual(
      await query(
        "select actor_discord_id, actor_user_id, receiver_discord_id, receiver_user_id from bot_log",
      ),
      [
        {
          actor_discord_id: ADMIN,
          actor_user_id: null,
          receiver_discord_id: ANN,
          receiver_user_id: null,
        },
      ],
    );
    const { cleanUp } = await import("./clean-up");
    await query("update bot_log set created_at = now() - interval '364 days'");
    await cleanUp();
    assert.equal(await count("bot_log"), 1);
    await query("update bot_log set created_at = now() - interval '366 days'");
    await cleanUp();
    assert.equal(await count("bot_log"), 0);
  });

  test("only our own server learns /gift", async () => {
    await answer({ ...press(ADMIN, ""), type: 1 }, options).later!();
    assert.deepEqual(
      calls.map(({ path }) => path),
      ["/applications/1/commands", "/applications/1/guilds/900/commands"],
    );
    assert.deepEqual(calls[1].body, JSON.parse(JSON.stringify([GIFT_COMMAND])));
    const paths: string[] = [];
    mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
      if (init.method === "PUT") paths.push(url);
      return Response.json(url.endsWith("/@me") ? { id: "1" } : []);
    });
    await timetable.addMissingCommands("secret", SERVER);
    assert.equal(paths.length, 2);
    assert.match(paths[1], /\/guilds\/900\/commands$/);
  });
});
