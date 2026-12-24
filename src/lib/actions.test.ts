import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import {
  after,
  afterEach,
  before,
  beforeEach,
  describe,
  mock,
  test,
} from "node:test";
import { createTestDatabase, NEEDS_DATABASE } from "../../test/database";

// What people can call from their browser: whether it checks who is asking.

const SECRET = "only for tests, only for tests, 32+";

describe("server actions", NEEDS_DATABASE, () => {
  let database: Awaited<ReturnType<typeof createTestDatabase>>;
  let bans: typeof import("./ban-actions");
  let forum: typeof import("./forum-actions");
  let messages: typeof import("./message-actions");
  let reports: typeof import("./report-actions");
  let loot: typeof import("./loot-actions");
  let lootData: typeof import("./loot-data");
  let imports: typeof import("./import-actions");
  let lists: typeof import("./list-actions");
  let accounts: typeof import("./auth-actions");
  let auth: typeof import("./auth");
  let friendData: typeof import("./friend-data");
  let messageData: typeof import("./message-data");
  let forumData: typeof import("./forum-data");
  let keptData: typeof import("./kept-data");
  let imageRoute: typeof import("../app/api/images/[id]/route");
  let messagesRoute: typeof import("../app/api/messages/[id]/route");

  before(async () => {
    database = await createTestDatabase();
    Object.assign(process.env, {
      BETTER_AUTH_SECRET: SECRET,
      BETTER_AUTH_URL: "http://localhost:3000",
      DISCORD_CLIENT_ID: "x",
      DISCORD_CLIENT_SECRET: "y",
    });
    bans = await import("./ban-actions");
    forum = await import("./forum-actions");
    messages = await import("./message-actions");
    reports = await import("./report-actions");
    loot = await import("./loot-actions");
    lootData = await import("./loot-data");
    imports = await import("./import-actions");
    lists = await import("./list-actions");
    accounts = await import("./auth-actions");
    auth = await import("./auth");
    friendData = await import("./friend-data");
    messageData = await import("./message-data");
    forumData = await import("./forum-data");
    keptData = await import("./kept-data");
    imageRoute = await import("../app/api/images/[id]/route");
    messagesRoute = await import("../app/api/messages/[id]/route");
  });
  after(() => database.drop());

  const query = async (text: string, values: unknown[] = []) =>
    (await database.pool.query(text, values)).rows;
  const count = async (table: string) =>
    (await query(`select 1 from ${table}`)).length;

  /** Someone with a login, a session and a public profile. */
  async function addUser(id: string) {
    await query(
      `insert into "user" (id, name, email, email_verified)
       values ($1, $1, $1 || '@test.invalid', true)`,
      [id],
    );
    await query(
      `insert into account (id, user_id, provider_id, account_id)
       values ($1, $1, 'discord', $1)`,
      [id],
    );
    await query(
      `insert into session (id, user_id, token, expires_at)
       values ($1, $1, 'token-' || $1, now() + interval '1 day')`,
      [id],
    );
    await query(
      "insert into profile (user_id, handle, name) values ($1, $1, $1)",
      [id],
    );
  }

  /** Everything after this comes from their browser. Null is signed out. */
  function as(id: string | null) {
    const token = `token-${id}`;
    const signature = createHmac("sha256", SECRET)
      .update(token)
      .digest("base64");
    const cookie = `better-auth.session_token=${encodeURIComponent(`${token}.${signature}`)}`;
    (globalThis as { testHeaders?: Headers }).testHeaders = new Headers(
      id ? { cookie } : {},
    );
  }

  beforeEach(async () => {
    await query('truncate "user", ban, kept_message, kept_post, topic cascade');
    for (const id of ["ann", "bob", "mod", "mod2"]) await addUser(id);
    await query("insert into moderator values ('mod'), ('mod2')");
  });
  afterEach(() => mock.restoreAll());

  const post = { body: "Hello", images: [] };
  const newTopic = (board = "anime") =>
    forum.startTopic(board, { title: "Hello", post, poll: null });

  test("only moderators ban, and never each other", async () => {
    const { rows } = await database.pool.query(
      "insert into kept_post (body, is_edit, logins, reasons, reported_at) values ('x', false, '{l}', '{spam}', now()) returning id",
    );
    for (const id of [null, "ann"]) {
      as(id);
      for (const result of [
        await bans.banPerson("bob", "day", "x"),
        await bans.unbanPerson("bob"),
        await bans.banMessageWriter(1, "day", "x"),
        await bans.banKeptPostWriter(rows[0].id, "day", "x"),
      ]) {
        assert.match(result.error ?? "", /Only moderators/);
      }
    }
    assert.equal(await count("ban"), 0);
    as("mod");
    const other = await bans.banPerson("mod2", "day", "x");
    assert.match(other.error ?? "", /Moderators can't/);
    assert.deepEqual(await bans.banPerson("bob", "day", "x"), {});
    assert.deepEqual(await bans.banKeptPostWriter(rows[0].id, "day", "x"), {});
    as("bob");
    const topic = await newTopic();
    assert.match(("error" in topic && topic.error) || "", /banned/);
    as("mod");
    assert.deepEqual(await bans.unbanPerson("bob"), {});
    as("bob");
    assert.ok("href" in (await newTopic()));
  });

  test("only moderators settle reports, and staff boards are theirs", async () => {
    as("bob");
    const staff = await newTopic("announcements");
    assert.match(("error" in staff && staff.error) || "", /Only moderators/);
    await newTopic();
    const [{ id, topic_id: topicId }] = await query("select * from post");
    for (const person of [null, "ann"]) {
      as(person);
      for (const result of [
        await forum.decideOnPost(id, "remove"),
        await forum.switchTopic(topicId, "lock"),
        await messages.decideOnMessage(1, "keep"),
        await reports.decideOnReview("bob", 1, "remove"),
        await reports.finishKeptPost(1),
      ]) {
        assert.ok("error" in result && result.error);
      }
    }
    as("ann");
    const edit = await forum.editPost(id, { body: "hacked", images: [] });
    assert.match(("error" in edit && edit.error) || "", /can't be changed/);
    const [before] = await forumData.getPosts(topicId, 1);
    assert.equal(before.body, "Hello");
    as("mod");
    await forum.decideOnPost(id, "remove");
    const [after] = await forumData.getPosts(topicId, 1);
    assert.equal(after.body, "");
  });

  test("pictures of removed and deleted posts are for moderators", async () => {
    const [topic] = await query(
      "insert into topic (board, title, user_id) values ('anime', 'T', 'bob') returning id",
    );
    const [{ id }] = await query(
      "insert into post (topic_id, user_id, body) values ($1, 'bob', 'x') returning id",
      [topic.id],
    );
    const image = "A".repeat(22);
    await query(
      `insert into image (id, user_id, post_id, type, width, height, size, data)
       values ($1, 'bob', $2, 'image/gif', 1, 1, 3, 'abc')`,
      [image, id],
    );
    // One after another: they share the browser.
    const inTurn = async () => {
      const seen = [];
      for (const person of [null, "bob", "mod"]) {
        as(person);
        const answer = await imageRoute.GET(new Request("http://x/"), {
          params: Promise.resolve({ id: image }),
        });
        const cache = answer.headers.get("cache-control") ?? "";
        seen.push(cache.startsWith("public") ? "public" : answer.status);
      }
      return seen;
    };
    assert.deepEqual(await inTurn(), ["public", "public", "public"]);
    await query("update post set removed_at = now()");
    assert.deepEqual(await inTurn(), [404, 404, 200]);
    await query("update post set removed_at = null");
    await forumData.reportPost("ann", id, "abuse");
    await forumData.deletePost("bob", id);
    assert.equal(await count("image"), 0);
    assert.deepEqual(await inTurn(), [404, 404, 200]);
  });

  async function befriend() {
    await friendData.requestFriend("ann", "bob");
    await friendData.acceptFriend("bob", "ann");
  }

  test("messages only go to whoever the page was made for", async () => {
    await befriend();
    await messageData.insertMessage("ann", "bob", "Hi", "key");
    const get = (viewer: string) =>
      messagesRoute.GET(new Request(`http://x/?viewer=${viewer}`), {
        params: Promise.resolve({ id: "ann" }),
      });
    as("mod");
    assert.equal((await get("bob")).status, 401);
    assert.deepEqual((await (await get("mod")).json()).messages, []);
    as("bob");
    assert.equal((await (await get("bob")).json()).messages[0].body, "Hi");
  });

  test("deleting an account removes everything but open reports", async () => {
    await befriend();
    const { id } = await messageData.insertMessage("bob", "ann", "Rude", "key");
    await messageData.reportMessage("ann", id, "abuse");
    as("bob");
    await newTopic();
    const [{ id: postId }] = await query("select id from post");
    await forumData.reportPost("ann", postId, "spam");
    await query(
      "insert into list_entry (user_id, anime_id, status) values ('bob', 1, 'planning'), ('ann', 1, 'planning')",
    );
    await query("insert into loot_box values ('bob', '2026-12-01')");
    await accounts.deleteAccount();
    const left = await query('select id from "user" order by id');
    assert.deepEqual(
      left.map((row) => row.id),
      ["ann", "mod", "mod2"],
    );
    const counts = {
      list_entry: 1,
      loot_box: 0,
      message: 0,
      post: 0,
      kept_message: 1,
      kept_post: 1,
      profile: 3,
      session: 3,
      account: 3,
    };
    for (const [table, number] of Object.entries(counts)) {
      assert.equal(await count(table), number, table);
    }
    const [item] = await keptData.getKeptPosts(10);
    assert.deepEqual([item.userId, item.name], [null, "bob"]);
  });

  test("signing up takes a verified email, and tokens aren't stored", async () => {
    const { internalAdapter } = await auth.getAuth()!.$context;
    const person = (id: string, emailVerified: boolean) =>
      internalAdapter.createOAuthUser(
        { name: id, email: `${id}@test.invalid`, emailVerified },
        {
          providerId: "google",
          accountId: id,
          accessToken: "secret",
          refreshToken: "secret",
          idToken: "secret",
        },
      );
    await assert.rejects(person("eve", false));
    assert.equal(await count("\"user\" where name = 'eve'"), 0);
    await person("dan", true);
    const [row] = await query(
      "select access_token, refresh_token, id_token from account where account_id = 'dan'",
    );
    assert.deepEqual(row, {
      access_token: null,
      refresh_token: null,
      id_token: null,
    });
  });

  test("a ban learns of a login that's connected later", async () => {
    as("mod");
    await bans.banPerson("bob", "week", "x");
    const { internalAdapter } = await auth.getAuth()!.$context;
    await internalAdapter.createAccount({
      userId: "bob",
      providerId: "google",
      accountId: "bob",
    });
    const [{ logins }] = await query("select logins from ban");
    assert.equal(logins.length, 2);
    // Taking one off is remembered, for when they leave.
    await internalAdapter.deleteAccount("bob");
    assert.equal(await count("past_login"), 1);
    assert.equal(await count("account where user_id = 'bob'"), 1);
  });

  /** Answers like AniList. Returns how often it was asked. */
  function standInForAniList() {
    let calls = 0;
    const character = (id: number, favourites: number) => ({
      id,
      favourites,
      name: { full: `Character ${id}` },
      image: { large: "x.png" },
      media: {
        nodes: [{ title: { romaji: "Show", english: null }, isAdult: false }],
      },
      anime: { nodes: [] },
    });
    mock.method(
      globalThis,
      "fetch",
      async (_url: string, init: RequestInit) => {
        calls++;
        const { query: text, variables } = JSON.parse(String(init.body));
        if (/MediaListCollection/.test(text)) {
          const entries = [1, 2, 3].map((id) => ({
            status: "COMPLETED",
            score: 9,
            progress: 12,
            updatedAt: 1,
            media: {
              id,
              status: "FINISHED",
              episodes: 12,
              chapters: null,
              isAdult: id === 3,
              title: { romaji: `Show ${id}`, english: null },
            },
          }));
          return Response.json({
            data: {
              MediaListCollection: {
                hasNextChunk: false,
                lists: [{ entries }],
              },
            },
          });
        }
        if (/\bMedia\(/.test(text)) {
          return Response.json({
            data: {
              Media: {
                id: variables.id,
                status: variables.id === 404 ? "NOT_YET_RELEASED" : "RELEASING",
                episodes: null,
                chapters: null,
              },
            },
          });
        }
        const ids: number[] =
          variables.ids ??
          Array.from(
            { length: 50 },
            (_, i) => (variables.page ?? 1) * 1000 + i,
          );
        return Response.json({
          data: {
            newest: { characters: [character(9999, 0)] },
            last: { characters: [character(1, 235)] },
            Page: {
              characters: ids.map((id) => character(id, id % 2 ? 1 : 50)),
            },
          },
        });
      },
    );
    return () => calls;
  }

  test("one box a day, also from many tabs, and trades take ten cards", async () => {
    standInForAniList();
    as("ann");
    const boxes = await Promise.all(
      [1, 2, 3, 4].map(() => loot.openDailyBox()),
    );
    const ids = boxes.map((box) =>
      "cards" in box ? box.cards.map((card) => card.id) : [],
    );
    assert.equal(ids[0].length, 10);
    for (const box of ids) assert.deepEqual(box, ids[0]);
    assert.equal(await count("loot_character"), 10);
    const [{ day }] = await query("select day::text from loot_box");
    const keys = Array.from({ length: 10 }, (_, i) => `${day}:${i}`);
    as("bob");
    assert.ok("error" in (await loot.tradeForBox(keys)));
    as("ann");
    assert.ok("error" in (await loot.tradeForBox(keys.slice(1))));
    assert.ok(
      "error" in (await loot.tradeForBox([...keys.slice(1), `${day}:99`])),
    );
    const trades = await Promise.all(
      [1, 2, 3].map(() => loot.tradeForBox(keys)),
    );
    assert.equal(trades.filter((trade) => "cards" in trade).length, 1);
    assert.equal(await count("loot_character where traded_at is null"), 5);
    assert.equal(await count("loot_character"), 15);
    // What was traded doesn't count as owned any more.
    const owned = await lootData.getOwned("ann", 50);
    assert.equal(
      owned.reduce((sum, card) => sum + card.copies, 0),
      5,
    );
    assert.ok("error" in (await loot.openFreeTestBox()));
  });

  test("only every seventh day has a double box", async () => {
    standInForAniList();
    const sizes = [];
    for (let day = 1; day <= 8; day++) {
      sizes.push((await lootData.openBox("ann", `2026-12-0${day}`)).length);
    }
    assert.deepEqual(sizes, [10, 10, 10, 10, 10, 10, 20, 10]);
  });

  const listOf = async () =>
    (
      await query(
        "select user_id, anime_id, status, score, progress from list_entry order by 1, 2",
      )
    ).map((row) => Object.values(row).join(" "));

  test("an import only replaces what's there when asked", async () => {
    standInForAniList();
    await query(
      `insert into list_entry (user_id, anime_id, status, score, progress)
       values ('ann', 1, 'watching', 5, 4), ('bob', 1, 'watching', 5, 4), ('ann', 7, 'paused', 1, 1)`,
    );
    as("ann");
    assert.deepEqual(
      await imports.importFromAniList("anime", "someone", false),
      {
        added: 1,
        updated: 0,
        kept: 1,
        missing: ["Show 3"],
      },
    );
    assert.deepEqual(await listOf(), [
      "ann 1 watching 5 4",
      "ann 2 completed 9 12",
      "ann 7 paused 1 1",
      "bob 1 watching 5 4",
    ]);
    await imports.importFromAniList("anime", "someone", true);
    assert.deepEqual(await listOf(), [
      "ann 1 completed 9 12",
      "ann 2 completed 9 12",
      "ann 7 paused 1 1",
      "bob 1 watching 5 4",
    ]);
  });

  test("what isn't out yet can only be planned", async () => {
    standInForAniList();
    as("ann");
    const watching = { status: "watching", score: 9, progress: 1 } as const;
    await lists.saveToList("anime", 404, watching);
    await lists.saveToList("anime", 1, watching);
    assert.deepEqual(await listOf(), [
      "ann 1 watching 9 1",
      "ann 404 planning  0",
    ]);
    // From before that rule.
    await query("update list_entry set status = 'watching'");
    assert.ok("error" in (await lists.finishNext("anime", 404)));
    assert.deepEqual(await listOf(), [
      "ann 1 watching 9 1",
      "ann 404 watching  0",
    ]);
  });
});
