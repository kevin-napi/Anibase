import assert from "node:assert/strict";
import { generateKeyPairSync, sign } from "node:crypto";
import { afterEach, mock, test } from "node:test";
import { answer, isFromDiscord, type Interaction } from "./discord.ts";
import { readPress, ROLE_NAMES, roles, welcome } from "./shasho.ts";

const options = { site: "https://anibase.test", botToken: "secret" };
const GUILD = "900";
const press = (custom_id: string, mine: string[] = []): Interaction => ({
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
  const old = signed("{}", now / 1000 - 600);
  assert.equal(isFromDiscord(key, old, "{}", now), false);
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

test("posting makes missing roles, and passes over powerful ones", async () => {
  const existing = [
    { id: GUILD, name: "@everyone", permissions: "1024", managed: false },
    { id: "11", name: "Passenger", permissions: "1024", managed: false },
    { id: "12", name: "New episodes", permissions: "8", managed: false },
    { id: "13", name: "Events", permissions: "0", managed: true },
  ];
  let next = 100;
  const calls = fakeDiscord(({ method, path }) => {
    if (path !== `/guilds/${GUILD}/roles`) return {};
    return method === "GET" ? existing : { id: String(next++) };
  });
  const { body, later } = answer(command("welcome"), options);
  assert.equal(body.type, 5);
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
    "Open Anibase": options.site,
  });
  const last = calls.at(-1)!;
  assert.equal(last.path, "/webhooks/1/reply-token/messages/@original");
  assert.match(JSON.stringify(last.body), /Posted!/);
});

test("a button turns a role on, and off again", async () => {
  const id = buttons(roles(["21", "22", "23", "24"]))["Events"];
  assert.equal(id, "toggle:23");
  for (const [mine, method, says] of [
    [[], "PUT", /Done!/],
    [["23"], "DELETE", /no more news/],
  ] as const) {
    const calls = fakeDiscord();
    await answer(press(id, [...mine]), options).later!();
    assert.equal(calls[0].method, method);
    assert.equal(calls[0].path, `/guilds/${GUILD}/members/7/roles/23`);
    assert.match(JSON.stringify(calls[1].body), says);
    mock.restoreAll();
  }
});

test("reading the rules gives the passenger role, and never takes it", async () => {
  const calls = fakeDiscord();
  await answer(press("read:11"), options).later!();
  assert.equal(calls[0].method, "PUT");
  assert.equal(answer(press("read:11", ["11"]), options).later, undefined);
});

test("says so when Discord refuses", async () => {
  mock.method(console, "error", () => {});
  for (const [status, says] of [
    [403, /Manage Roles/],
    [500, /delayed/],
  ] as const) {
    const calls = fakeDiscord(({ method }) =>
      method === "PUT" ? new Response("no", { status }) : {},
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
