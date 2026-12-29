import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { setTimeout } from "node:timers/promises";
import { randomBytes } from "node:crypto";
import { after, before, beforeEach, describe, mock, test } from "node:test";
import type pg from "pg";
import { createTestDatabase, NEEDS_DATABASE } from "../../test/database";
import type { ListEntry } from "./list";
import type { BadgeFacts } from "./badges";
import type { FavoriteKind, ProfileInput } from "./profile";
import { COMMANDS } from "./shasho";
import type { Airing } from "./types";

const DAY = 24 * 60 * 60 * 1000;

describe("with a database", NEEDS_DATABASE, () => {
  let database: Awaited<ReturnType<typeof createTestDatabase>>;
  let pool: pg.Pool;
  let bans: typeof import("./ban-data");
  let friends: typeof import("./friend-data");
  let forum: typeof import("./forum-data");
  let discord: typeof import("./discord-data");
  let timetable: typeof import("./timetable");
  let notices: typeof import("./notification-data");
  let airingNotices: typeof import("./airing-notices");
  let lists: typeof import("./list-data");
  let reviews: typeof import("./report-data");
  let messages: typeof import("./message-data");
  let passports: typeof import("./passport-data");
  let kept: typeof import("./kept-data");
  let images: typeof import("./image-data");
  let reviewData: typeof import("./review-data");
  let profiles: typeof import("./profile-data");
  let portraits: typeof import("./spotlight-data");
  let staff: typeof import("./staff-data");

  before(async () => {
    database = await createTestDatabase();
    pool = database.pool;
    process.env.BETTER_AUTH_SECRET = "only for tests";
    bans = await import("./ban-data");
    friends = await import("./friend-data");
    forum = await import("./forum-data");
    discord = await import("./discord-data");
    timetable = await import("./timetable");
    notices = await import("./notification-data");
    airingNotices = await import("./airing-notices");
    lists = await import("./list-data");
    reviews = await import("./report-data");
    messages = await import("./message-data");
    passports = await import("./passport-data");
    kept = await import("./kept-data");
    images = await import("./image-data");
    reviewData = await import("./review-data");
    profiles = await import("./profile-data");
    portraits = await import("./spotlight-data");
    staff = await import("./staff-data");
  });

  after(() => database?.drop());

  beforeEach(() =>
    pool.query(
      'truncate "user", ban, kept_message, kept_post, topic, episode_channel cascade',
    ),
  );

  /** Adds a login without telling the ban code, as when that fails. */
  async function addLogin(userId: string, login: string) {
    await pool.query(
      `insert into account (id, user_id, provider_id, account_id, updated_at)
       values ($1, $2, $3, $3, now())`,
      [randomBytes(8).toString("hex"), userId, login],
    );
  }

  async function connect(userId: string, login: string) {
    await addLogin(userId, login);
    await bans.followBan(userId);
  }

  const disconnect = (userId: string, login: string) =>
    pool.query("delete from account where user_id = $1 and provider_id = $2", [
      userId,
      login,
    ]);

  /** Someone who has been here for a while. */
  const addUser = (id: string) =>
    pool.query(
      `insert into "user" (id, name, email, email_verified, updated_at, created_at)
       values ($1, $1, $1 || '@test.invalid', true, now(), now() - interval '1 year')`,
      [id],
    );

  async function signUp(id: string, ...logins: string[]) {
    await addUser(id);
    for (const login of logins) await connect(id, login);
  }

  const deleteAccount = (id: string) =>
    pool.query('delete from "user" where id = $1', [id]);

  const forGood = { reason: "For good", until: null };
  const forDays = (days: number) => ({
    reason: `${days} days`,
    until: new Date(Date.now() + days * DAY),
  });
  const reason = async (id: string) => (await bans.getBan(id))?.reason;

  test("a ban knows of logins that were taken off before it", async () => {
    await signUp("ann", "discord", "google");
    await bans.rememberLogin("ann", "discord", "ann-discord");
    await disconnect("ann", "discord");
    await bans.saveBan("ann", forGood);
    const { rows } = await pool.query("select logins from ban");
    assert.equal(rows[0].logins.length, 2);
  });

  test("a ban holds until it's over or lifted, for that person only", async () => {
    await signUp("ann", "discord-1");
    await signUp("bob", "discord-2");
    await bans.saveBan("ann", forDays(1));
    assert.equal(await reason("ann"), "1 days");
    assert.equal(await reason("bob"), undefined);
    await bans.saveBan("ann", forDays(-1));
    assert.equal(await reason("ann"), undefined);
    await bans.saveBan("ann", forGood);
    await bans.deleteBan("mod", "ann");
    assert.equal(await reason("ann"), undefined);
  });

  test("deleting the account and coming back doesn't help", async () => {
    await signUp("ann", "discord-1", "google-1");
    await bans.saveBan("ann", forGood);
    await deleteAccount("ann");
    await signUp("ann2", "discord-1");
    await signUp("ann3", "google-1");
    assert.equal(await reason("ann2"), "For good");
    assert.equal(await reason("ann3"), "For good");
  });

  test("moving a login to a new account doesn't help", async () => {
    await signUp("ann", "discord-1", "google-1");
    await bans.saveBan("ann", forGood);
    await disconnect("ann", "google-1");
    await signUp("ann2", "google-1");
    assert.equal(await reason("ann2"), "For good");
    assert.equal(await reason("ann"), "For good");
    // Nor does a login that the second account adds.
    await connect("ann2", "discord-3");
    await deleteAccount("ann2");
    await signUp("ann4", "discord-3");
    assert.equal(await reason("ann4"), "For good");
  });

  test("a login that's connected and taken off again is remembered", async () => {
    await signUp("ann", "discord-1");
    await bans.saveBan("ann", forDays(7));
    await connect("ann", "google-1");
    await disconnect("ann", "discord-1");
    await bans.saveBan("ann", forGood);
    await deleteAccount("ann");
    await signUp("ann2", "discord-1");
    assert.equal(await reason("ann2"), "For good");
  });

  test("the longest of several bans counts", async () => {
    await signUp("ann", "discord-1");
    await bans.saveBan("ann", forGood);
    await deleteAccount("ann");
    await signUp("ann2", "google-1");
    await bans.saveBan("ann2", forDays(1));
    await disconnect("ann2", "google-1");
    await connect("ann2", "discord-1");
    assert.equal(await reason("ann2"), "For good");
    // The shorter ban's logins are kept too.
    await deleteAccount("ann2");
    await signUp("ann3", "google-1");
    assert.equal(await reason("ann3"), "For good");
  });

  test("a ban holds even if the check at sign-up failed", async () => {
    await signUp("ann", "discord-1");
    await bans.saveBan("ann", forGood);
    await deleteAccount("ann");
    await addUser("ann2");
    await addLogin("ann2", "discord-1");
    assert.equal(await reason("ann2"), "For good");
  });

  test("lifting or shortening a ban works from any of their accounts", async () => {
    await signUp("ann", "discord-1", "google-1");
    await bans.saveBan("ann", forGood);
    await disconnect("ann", "google-1");
    await signUp("ann2", "google-1");
    await bans.saveBan("ann2", forDays(1));
    assert.equal(await reason("ann"), "1 days");
    await bans.deleteBan("mod", "ann2");
    assert.equal(await reason("ann"), undefined);
    assert.equal(await reason("ann2"), undefined);
  });

  test("finished bans are forgotten once the account is gone", async () => {
    await signUp("ann", "discord-1");
    await bans.saveBan("ann", forDays(-1));
    await deleteAccount("ann");
    await signUp("bob", "discord-2");
    const { rows } = await pool.query("select id from ban");
    assert.equal(rows.length, 0);
  });

  test("many checks at once keep one ban with every login", async () => {
    await signUp("ann", "discord-1");
    await bans.saveBan("ann", forGood);
    await deleteAccount("ann");
    await addUser("ann2");
    await addLogin("ann2", "discord-1");
    await addLogin("ann2", "google-1");
    const all = await Promise.all(
      Array.from({ length: 10 }, () => reason("ann2")),
    );
    assert.ok(all.every((text) => text === "For good"));
    const { rows } = await pool.query("select user_id, logins from ban");
    assert.equal(rows.length, 1);
    assert.equal(rows[0].user_id, "ann2");
    assert.equal(rows[0].logins.length, 2);
  });

  test("logins added at the same moment are all remembered", async () => {
    await signUp("ann", "discord-1");
    await bans.saveBan("ann", forDays(1));
    const logins = Array.from({ length: 8 }, (_, index) => `google-${index}`);
    await Promise.all([
      ...logins.map((login) => connect("ann", login)),
      bans.saveBan("ann", forGood),
    ]);
    const { rows } = await pool.query("select reason, logins from ban");
    assert.equal(rows.length, 1);
    assert.equal(rows[0].reason, "For good");
    assert.equal(rows[0].logins.length, 1 + logins.length);
  });

  /** Bob is a moderator, Cat an admin and Eve an owner. */
  async function addTeam() {
    await signUp("bob", "discord-bob", "google-bob");
    await signUp("cat", "discord-cat");
    await signUp("eve", "discord-eve");
    await pool.query(
      `insert into moderator (user_id, is_admin, is_owner)
       values ('bob', false, false), ('cat', true, false), ('eve', false, true)`,
    );
  }
  const muted = async (id: string) => (await bans.getBan(id))?.isMute;

  test("a muted moderator can't get out through another account", async () => {
    await addTeam();
    assert.equal(await bans.saveMute("cat", "bob", forDays(7)), null);
    // Bob moves one of his logins to an account that isn't staff.
    await bans.rememberLogin("bob", "google-bob", "google-bob");
    await disconnect("bob", "google-bob");
    await signUp("alt", "google-bob");
    assert.equal(await muted("alt"), true);
    assert.match((await bans.deleteBan("bob", "alt"))!, /Only admins/);
    // Nor by having a shorter ban take its place.
    assert.match((await bans.saveBan("alt", forDays(1)))!, /moderator now/);
    const { rows } = await pool.query("select logins from ban");
    const google = rows[0].logins.slice(1);
    assert.match((await bans.banLeaver(google, forDays(1)))!, /Moderators/);
    assert.equal(await reason("bob"), "7 days");
    assert.equal(await muted("bob"), true);
    assert.equal(await bans.deleteBan("cat", "alt"), null);
    assert.equal(await reason("bob"), undefined);
  });

  test("a mute that's over doesn't come back as a ban on staff", async () => {
    await addTeam();
    await bans.saveMute("cat", "bob", forDays(-1));
    await disconnect("bob", "google-bob");
    await signUp("alt", "google-bob");
    // It would take along the logins that the old one knew of.
    assert.match((await bans.saveBan("alt", forGood))!, /moderator now/);
    assert.equal(await reason("bob"), undefined);
  });

  test("a mute never reaches others on the team, or replaces a ban", async () => {
    await addTeam();
    // Eve now has a login that was Bob's.
    await bans.rememberLogin("bob", "old", "old");
    await connect("eve", "old");
    assert.match((await bans.saveMute("cat", "bob", forDays(1)))!, /too/);
    assert.equal(await reason("eve"), undefined);
    await disconnect("eve", "old");
    assert.equal(await bans.saveMute("cat", "bob", forDays(1)), null);
    await bans.deleteBan("cat", "bob");

    // Bob takes over a login that's banned.
    await signUp("ann", "discord-1");
    await bans.saveBan("ann", forGood);
    await disconnect("ann", "discord-1");
    await connect("bob", "discord-1");
    assert.equal(await muted("bob"), false);
    assert.match((await bans.saveMute("cat", "bob", forDays(1)))!, /banned/);
    assert.match((await bans.deleteBan("bob", "ann"))!, /Only admins/);
    assert.equal(await reason("ann"), "For good");
    assert.equal(await bans.deleteBan("cat", "bob"), null);
    assert.equal(await reason("ann"), undefined);
  });

  test("a mute outlasts the role and the account", async () => {
    await addTeam();
    await bans.saveMute("cat", "bob", forDays(7));
    assert.equal(await staff.changeRole("eve", "bob", null), null);
    assert.equal(await muted("bob"), true);
    await deleteAccount("bob");
    await signUp("bob2", "discord-bob");
    assert.equal(await muted("bob2"), true);
    // Without a role, a ban can replace it, and any moderator can lift it.
    assert.equal(await bans.saveBan("bob2", forGood), null);
    assert.equal(await muted("bob2"), false);
    assert.equal(await bans.deleteBan("mod", "bob2"), null);
    assert.equal(await reason("bob2"), undefined);
  });

  test("a role and a ban at the same moment never both go through", async () => {
    await addTeam();
    await signUp("ann", "discord-1");
    await pool.query(
      "insert into profile (user_id, handle, name) values ('ann', 'ann', 'Ann')",
    );
    for (let i = 0; i < 10; i++) {
      const results = await Promise.all([
        staff.addStaff("eve", "ann", "moderator"),
        bans.saveBan("ann", forGood),
      ]);
      assert.equal(results.filter((error) => error === null).length, 1);
      await pool.query("delete from ban");
      await pool.query("delete from moderator where user_id = 'ann'");
    }
  });

  test("two admins who mute each other at once don't both succeed", async () => {
    await addTeam();
    await signUp("dan", "discord-dan");
    await pool.query(
      "insert into moderator (user_id, is_admin) values ('dan', true)",
    );
    const results = await Promise.all([
      bans.saveMute("cat", "dan", forDays(1)),
      bans.saveMute("dan", "cat", forDays(1)),
    ]);
    assert.equal(results.filter((error) => error === null).length, 1);
  });

  test("the team is listed with roles and mutes, also without a profile", async () => {
    await addTeam();
    await pool.query(
      "insert into profile (user_id, handle, name) values ('bob', 'bob', 'Bob')",
    );
    await bans.saveMute("eve", "bob", forDays(1));
    await bans.saveMute("eve", "cat", forDays(-1));
    assert.deepEqual(
      (await staff.getStaff()).map(({ userId, role, handle, ban }) => [
        userId,
        role,
        handle,
        ban?.isMute,
      ]),
      [
        ["eve", "owner", null, undefined],
        ["cat", "admin", null, undefined],
        ["bob", "moderator", "bob", true],
      ],
    );
    const [person] = await bans.getBannedPeople(10);
    assert.deepEqual([person.role, person.isMute], ["moderator", true]);
    // As it is with a login that was banned for good before it was theirs.
    await pool.query("update ban set until = null, is_mute = false");
    assert.deepEqual(
      (await staff.getStaff()).map(({ ban }) => ban),
      [null, { until: null, isMute: false }, { until: null, isMute: false }],
    );
  });

  test("whoever stopped being an owner while they waited changes nothing", async () => {
    await addTeam();
    const only = "Only owners can do that.";
    assert.equal(await staff.changeRole("cat", "bob", "admin"), only);
    assert.equal(await staff.changeRole("cat", "bob", null), only);
    assert.equal(await staff.addStaff("cat", "ann", "admin"), only);
    const { rows } = await pool.query(
      "select user_id from moderator where not is_admin and not is_owner",
    );
    assert.deepEqual(rows, [{ user_id: "bob" }]);
  });

  test("a block ends a friendship and stops requests both ways", async () => {
    await signUp("ann", "discord-1");
    await signUp("bob", "discord-2");
    await friends.requestFriend("ann", "bob");
    await friends.acceptFriend("bob", "ann");
    assert.equal(await friends.getFriendship("ann", "bob"), "friends");
    await friends.blockPerson("ann", "bob");
    assert.equal(await friends.getFriendship("ann", "bob"), "blocked");
    assert.equal(await friends.getFriendship("bob", "ann"), "none");
    assert.equal(await friends.requestFriend("bob", "ann"), false);
    assert.equal(await friends.requestFriend("ann", "bob"), false);
    await friends.unblockPerson("bob", "ann"); // Not theirs to undo.
    assert.equal(await friends.requestFriend("bob", "ann"), false);
    await friends.unblockPerson("ann", "bob");
    assert.equal(await friends.requestFriend("bob", "ann"), true);
  });

  test("the bell tells about friend requests and accepted ones", async () => {
    for (const [i, id] of ["ann", "bob", "cat"].entries()) {
      await signUp(id, `discord-${i}`);
      await pool.query(
        "insert into profile (user_id, handle, name) values ($1, $1, $1)",
        [id],
      );
    }
    const lines = async (id: string) =>
      (await notices.getNotices(id, 20, new Date())).map(
        (notice) =>
          `${notice.title} ${"text" in notice ? notice.text : ""}${notice.isUnread ? " (new)" : ""}`,
      );
    await friends.requestFriend("ann", "bob");
    await friends.requestFriend("cat", "bob");
    assert.deepEqual(await lines("ann"), []);
    assert.equal(await notices.countUnread("bob"), 2);
    await notices.markFriendsRead("ann"); // Not Ann's to read.
    assert.equal(await notices.countUnread("bob"), 2);
    await notices.markAllRead("bob");
    assert.equal(await notices.countUnread("bob"), 0);
    assert.deepEqual(await lines("bob"), [
      "cat wants to be friends",
      "ann wants to be friends",
    ]);

    // Asking back accepts too.
    await friends.acceptFriend("bob", "ann");
    await friends.requestFriend("bob", "cat");
    assert.deepEqual(await lines("bob"), []);
    for (const id of ["ann", "cat"]) {
      assert.deepEqual(await lines(id), [
        "bob accepted your friend request (new)",
      ]);
      assert.equal(await notices.countUnread(id), 1);
    }

    await notices.saveSwitch("ann", "friends", false);
    assert.deepEqual(await lines("ann"), []);
    assert.equal(await notices.countUnread("ann"), 0);
    await pool.query(
      "update friendship set accepted_at = now() - interval '31 days'",
    );
    assert.deepEqual(await lines("cat"), []);

    await friends.removeFriend("cat", "bob");
    await friends.requestFriend("cat", "bob");
    assert.equal(await notices.countUnread("bob"), 1);
    await friends.blockPerson("bob", "cat");
    assert.equal(await notices.countUnread("bob"), 0);
  });

  test("people are found by name or username, closest first", async () => {
    const people = [
      ["ann", "ann", "Anna"],
      ["bob", "b_b", "Ann"],
      ["cat", "xannx", "100% Cat"],
      ["dan", "bxb", "Dan"],
    ];
    for (const [id, handle, name] of people) {
      await signUp(id, `discord-${id}`);
      await pool.query(
        "insert into profile (user_id, handle, name) values ($1, $2, $3)",
        [id, handle, name],
      );
    }
    await signUp("eve", "discord-eve"); // Has no public profile.
    await pool.query(`update "user" set image = 'secret'`);
    await pool.query(
      "update profile set picture = 'login' where handle = 'ann'",
    );
    const find = async (q: string, viewer: string | null = null) =>
      (await friends.searchProfiles(q, 1, viewer)).people.map(
        (it) => it.handle,
      );
    assert.deepEqual(await find("ANN"), ["ann", "b_b", "xannx"]);
    assert.deepEqual(await find("@ann"), ["ann", "xannx"]);
    assert.deepEqual(await find("eve"), []);
    // Not as wildcards.
    assert.deepEqual(await find("b_b"), ["b_b"]);
    assert.deepEqual(await find("0%"), ["xannx"]);
    assert.deepEqual(await find("0%t"), []);

    await friends.blockPerson("dan", "ann");
    assert.deepEqual(await find("ann", "dan"), ["b_b", "xannx"]);
    assert.deepEqual(await find("dan", "ann"), ["bxb"]);
    // Only for the one who blocked.
    assert.deepEqual(await find("ann", "bob"), ["ann", "b_b", "xannx"]);

    const first = await friends.searchProfiles("ann", 1, null, 2);
    const second = await friends.searchProfiles("ann", 2, null, 2);
    assert.equal(first.total, 3);
    assert.deepEqual(
      [...first.people, ...second.people].map((it) => it.loginImage),
      ["secret", null, null], // Only for those who show it.
    );

    // Someone called exactly that comes before other usernames.
    await signUp("fay", "discord-fay");
    await pool.query(
      "insert into profile (user_id, handle, name) values ('fay', 'aaa', 'Annabel')",
    );
    assert.deepEqual(await find("ANN"), ["ann", "b_b", "aaa", "xannx"]);
  });

  const post = (body: string) => ({ body, images: [] });

  test("search finds what was typed, and nothing it shouldn't", async () => {
    await signUp("ann", "discord-1");
    await signUp("bob", "discord-2");
    const a = await forum.insertTopic(
      "ann",
      "anime",
      "Best openings",
      post("Mine is 100% blue_bird"),
      null,
    );
    const b = await forum.insertTopic(
      "bob",
      "manga",
      "Quiet manga",
      post("Any openings here?"),
      null,
    );
    const reply = await forum.insertReply(
      "bob",
      a,
      post("Yokohama is better"),
      [],
    );
    const find = async (
      words: string[],
      board: string | null = null,
      viewer: string | null = null,
    ) => {
      const { topics, total } = (await forum.searchTopics(
        { words, board },
        1,
        viewer,
      ))!;
      assert.equal(total, topics.length);
      return topics.map(({ id }) => id);
    };
    assert.deepEqual(await find(["OPENINGS"]), [a, b]); // Titles first.
    assert.deepEqual(await find(["openings"], "manga"), [b]);
    assert.deepEqual(await find(["best", "yokohama"]), [a]);
    // Also when the longest word is only in the title.
    assert.deepEqual(await find(["openings", "mine"]), [a]);
    assert.deepEqual(await find(["quiet", "yokohama"]), []);
    // Not a topic that lost its posts.
    const { rows } = await pool.query(
      "insert into topic (user_id, board, title) values ('ann', 'anime', 'Empty shell') returning id",
    );
    assert.deepEqual(await find(["shell"]), []);
    await pool.query("delete from topic where id = $1", [rows[0].id]);
    // Not as wildcards.
    assert.deepEqual(await find(["100%"]), [a]);
    assert.deepEqual(await find(["1%blue"]), []);
    assert.deepEqual(await find(["blue_bird"]), [a]);
    assert.deepEqual(await find(["bl_e"]), []);
    assert.deepEqual(await find(["\\\\"]), []);
    // Blocked people's and removed posts don't count.
    await friends.blockPerson("ann", "bob");
    assert.deepEqual(await find(["yokohama"], null, "ann"), []);
    assert.deepEqual(await find(["yokohama"], null, "bob"), [a]);
    await pool.query("update post set removed_at = now() where id = $1", [
      reply,
    ]);
    assert.deepEqual(await find(["yokohama"]), []);
    await pool.query("update topic set removed_at = now() where id = $1", [a]);
    assert.deepEqual(await find(["openings"]), [b]);
  });

  test("titles change for their owner and for moderators only", async () => {
    await signUp("ann", "discord-1");
    await signUp("bob", "discord-2");
    const id = await forum.insertTopic("ann", "anime", "Old", post("a"), null);
    const title = async () => (await forum.getTopic(id))?.title;
    await assert.rejects(forum.renameTopic("bob", id, "Bob's", false));
    await forum.renameTopic("ann", id, "Ann's", false);
    assert.equal(await title(), "Ann's");
    await forum.setTopicFlags(id, { isLocked: true });
    await assert.rejects(forum.renameTopic("ann", id, "Later", false));
    await forum.renameTopic("bob", id, "Tidied", true);
    assert.equal(await title(), "Tidied");
  });

  test("a closed topic takes no votes", async () => {
    await signUp("ann", "discord-1");
    const poll = { question: "Q", options: ["a", "b"] };
    const id = await forum.insertTopic("ann", "anime", "Poll", post("a"), poll);
    await forum.saveVote("ann", id, 0);
    await forum.setTopicFlags(id, { isLocked: true });
    await assert.rejects(forum.saveVote("ann", id, 1));
    assert.equal((await forum.getPoll(id, "ann"))?.choice, 0);
  });

  test("a renamed topic can be reported again", async () => {
    await signUp("ann", "discord-1");
    await signUp("bob", "discord-2");
    const id = await forum.insertTopic("ann", "anime", "Nice", post("a"), null);
    const [{ id: postId, editedAt }] = await forum.getPosts(id, 1);
    assert.equal(editedAt, null);
    await forum.renameTopic("bob", id, "Tidied", true);
    assert.equal((await forum.getPosts(id, 1))[0].editedAt, null);
    await forum.reportPost("bob", postId, "abuse");
    await pool.query("update post_report set resolved_at = now()");
    const open = async () =>
      (await pool.query("select 1 from post_report where resolved_at is null"))
        .rowCount;
    await forum.reportPost("bob", postId, "abuse");
    assert.equal(await open(), 0);
    await forum.renameTopic("ann", id, "Rude", false);
    await forum.reportPost("bob", postId, "abuse");
    assert.equal(await open(), 1);
  });

  test("a match knows its place in the topic", async () => {
    await signUp("ann", "discord-1");
    const id = await forum.insertTopic("ann", "anime", "T", post("a"), null);
    await pool.query(
      "insert into post (topic_id, user_id, body) select $1, 'ann', 'n' || g from generate_series(1, 25) g",
      [id],
    );
    const found = await forum.searchTopics(
      { words: ["n23"], board: null },
      1,
      null,
    );
    assert.equal(found?.topics[0].match?.before, 23);
    // The first one that fits: "n2", and not "n20".
    const many = await forum.searchTopics(
      { words: ["n2"], board: null },
      1,
      null,
    );
    assert.equal(many?.topics[0].match?.body, "n2");
  });

  test("searches give up when the database is busy", async () => {
    const search = () =>
      forum.searchTopics({ words: ["busy"], board: null }, 1, null);
    const client = await pool.connect();
    try {
      await client.query("begin");
      await client.query("lock table post in access exclusive mode");
      const running = [search(), search()];
      const start = performance.now();
      assert.equal(await search(), null); // One too many: refused right away.
      assert.ok(performance.now() - start < 500);
      assert.deepEqual(await Promise.all(running), [null, null]);
    } finally {
      await client.query("rollback");
      client.release();
    }
    assert.deepEqual(await search(), { topics: [], total: 0 });
  });

  test("renaming doesn't get stuck on a moderator's decision", async () => {
    await signUp("ann", "discord-1");
    const id = await forum.insertTopic("ann", "anime", "T", post("a"), null);
    const [{ id: postId }] = await forum.getPosts(id, 1);
    for (let round = 0; round < 10; round++) {
      const results = await Promise.allSettled([
        forum.decidePost(postId, round % 2 ? "restore" : "remove"),
        forum.renameTopic("ann", id, `T${round}`, false),
      ]);
      assert.equal(results[0].status, "fulfilled");
      if (results[1].status === "rejected") {
        assert.match(String(results[1].reason), /can't be changed/);
      }
    }
  });

  test("losing connections doesn't stop the server", async () => {
    const count = () => forum.countTopics();
    await count();
    const cut = () =>
      pool.query(
        "select pg_terminate_backend(pid) from pg_stat_activity where datname = current_database() and application_name <> 'test'",
      );
    await cut(); // While they're idle.
    await setTimeout(200);
    await count();

    const client = await pool.connect();
    await client.query("begin");
    await client.query("lock table post, topic in access exclusive mode");
    // One plain query and one inside a transaction.
    const running = Promise.all([
      assert.rejects(count()),
      assert.rejects(forum.saveRating("ann", 1, 5)),
    ]);
    await setTimeout(200);
    await client.query(
      "select pg_terminate_backend(pid) from pg_stat_activity where wait_event_type = 'Lock' and datname = current_database() and application_name <> 'test'",
    );
    await running;
    await client.query("rollback");
    client.release();
    await count();
  });

  const airing = (id: number, episode: number, airingAt = 1000) => ({
    id,
    title: { romaji: `Show ${id}`, english: null },
    coverImage: { extraLarge: null, color: null },
    episode,
    isFinale: false,
    airingAt,
    popularity: 9000,
  });

  test("every episode gets one topic, even with many visitors", async () => {
    const week = [airing(1, 5), airing(1, 6, 2000), airing(2, 5)];
    await Promise.all(
      Array.from({ length: 6 }, () => forum.insertEpisodeTopics(week)),
    );
    const next = airing(2, 6, 3000);
    await forum.insertEpisodeTopics([...week, next, next]);
    const topics = await forum.getTopics("episodes", 1);
    assert.deepEqual(
      topics.map(({ title, replies }) => [title, replies]),
      [
        ["Show 2, episode 6", 0],
        ["Show 1, episode 6", 0],
        ["Show 2, episode 5", 0],
        ["Show 1, episode 5", 0],
      ],
    );
    assert.equal(topics[0].episode?.mediaId, 2);
    assert.deepEqual(
      (await forum.getEpisodeTopics(1, 9)).map(({ episode }) => episode),
      [6, 5],
    );
  });

  test("episode topics take replies, and stay away once removed", async () => {
    await signUp("ann", "discord-1");
    await forum.insertEpisodeTopics([airing(1, 5)]);
    const [{ id, lastPostAt }] = await forum.getTopics("episodes", 1);
    assert.deepEqual(await forum.getLatestTopics(9), []);
    const reply = await forum.insertReply("ann", id, post("Wow"), []);
    const [latest] = await forum.getLatestTopics(9);
    assert.equal(latest.replies, 1);
    assert.equal(await forum.deletePost("ann", reply), false);
    assert.deepEqual(await forum.getLatestTopics(9), []);
    // Back to when it aired.
    const [{ lastPostAt: after }] = await forum.getTopics("episodes", 1);
    assert.deepEqual(after, lastPostAt);
    await forum.insertReply("ann", id, post("Bad"), []);
    await pool.query("update post set removed_at = now()");
    assert.deepEqual(await forum.getLatestTopics(9), []);
    await assert.rejects(forum.renameTopic("ann", id, "Mine now", false));
    await forum.setTopicRemoved(id, true);
    await forum.insertEpisodeTopics([airing(1, 5)]);
    assert.deepEqual(await forum.getTopics("episodes", 1), []);
    assert.equal(await forum.getTopic(id), null);
  });

  test("everyone rates an episode once, while its topic is open", async () => {
    await signUp("ann", "discord-1");
    await signUp("bob", "discord-2");
    await forum.insertEpisodeTopics([airing(1, 5), airing(1, 6, 2000)]);
    const [, { id }] = await forum.getTopics("episodes", 1);
    const plain = await forum.insertTopic("ann", "anime", "T", post("a"), null);
    await assert.rejects(forum.saveRating("ann", plain, 5));
    await forum.saveRating("ann", id, 1);
    await forum.saveRating("ann", id, 5);
    await forum.saveRating("bob", id, 4);
    assert.deepEqual(await forum.getRatings(id, "bob"), {
      counts: [0, 0, 0, 1, 1],
      own: 4,
    });
    assert.equal((await forum.getRatings(id, undefined)).own, null);
    const [newest, rated] = await forum.getEpisodeTopics(1, 9);
    assert.deepEqual([newest.average, newest.ratings], [null, 0]);
    assert.deepEqual([rated.average, rated.ratings], [4.5, 2]);
    await assert.rejects(forum.saveRating("bob", id, 6));
    await forum.setTopicFlags(id, { isLocked: true });
    await assert.rejects(forum.saveRating("bob", id, 1));
    await forum.setTopicFlags(id, { isLocked: false });
    await forum.setTopicRemoved(id, true);
    await assert.rejects(forum.saveRating("bob", id, 1));
    assert.equal((await forum.getRatings(id, "bob")).own, 4);
    assert.equal((await forum.getEpisodeTopics(1, 9)).length, 1);
  });

  test("a postponed episode's topic moves to when it really aired", async () => {
    await signUp("ann", "discord-1");
    const week = (airingAt: number) =>
      [1, 2, 3].map((id) => airing(id, 5, airingAt));
    await forum.insertEpisodeTopics(week(1000));
    const [later, early] = await forum.getTopics("episodes", 1);
    await forum.insertReply("ann", later.id, post("Finally"), []);
    await forum.insertReply("ann", early.id, post("Postponed?"), []);
    await pool.query(
      "update post set created_at = to_timestamp(2000) where topic_id = $1",
      [early.id],
    );
    await forum.insertEpisodeTopics(week(9000));
    const [first, ...others] = await forum.getTopics("episodes", 1);
    assert.equal(first.id, later.id);
    assert.ok(+first.lastPostAt > 9_000_000);
    assert.deepEqual(
      others.map((topic) => [+topic.createdAt, +topic.lastPostAt]),
      [
        [9_000_000, 9_000_000],
        [9_000_000, 9_000_000],
      ],
    );
  });

  test("one person can only send so many reports a day", async () => {
    await signUp("ann", "discord-1");
    await signUp("bob", "discord-2");
    await signUp("cat", "discord-3");
    await pool.query(
      "insert into profile (user_id, handle, name) values ('ann', 'ann', 'Ann')",
    );
    await pool.query(
      "insert into review (user_id, media_id, kind, body) select 'ann', n, 'anime', 'Fine' from generate_series(1, 3) n",
    );
    const topicId = await forum.insertTopic(
      "ann",
      "anime",
      "T",
      post("a"),
      null,
    );
    await pool.query(
      "insert into post (topic_id, user_id, body) select $1, 'ann', 'b' from generate_series(1, 30)",
      [topicId],
    );
    const { rows } = await pool.query("select id from post order by id");
    const ids: number[] = rows.map(({ id }) => id);
    const reports = async () =>
      (
        await pool.query(
          "select (select count(*) from post_report) + (select count(*) from review_report) as n",
        )
      ).rows[0].n;

    await reviews.reportReview("bob", "ann", 1, "spam");
    // All at once, so none can slip past the limit.
    const sent = await Promise.allSettled(
      ids.map((id) => forum.reportPost("bob", id, "spam")),
    );
    const refused = sent.filter(({ status }) => status === "rejected");
    assert.equal(refused.length, ids.length - 19);
    assert.equal(await reports(), "20");
    await assert.rejects(
      reviews.reportReview("bob", "ann", 2, "spam"),
      /20 reports a day/,
    );
    // Others aren't held back by it.
    await forum.reportPost("cat", ids[0], "spam");
    await forum.reportPost("cat", ids[1], "spam");
    assert.equal(await reports(), "22");

    // Yesterday's don't count.
    await pool.query(
      `update report_log set created_at = now() - interval '25 hours'
       where ctid = (select min(ctid) from report_log where user_id = 'bob')`,
    );
    await reviews.reportReview("bob", "ann", 2, "spam");
    await assert.rejects(reviews.reportReview("bob", "ann", 3, "spam"));
    await pool.query(
      "update report_log set created_at = now() - interval '25 hours'",
    );
    await reviews.reportReview("bob", "ann", 3, "spam");
    assert.equal(await reports(), "24");
  });

  describe("what people may do in the forum", () => {
    const pollInput = { question: "Best?", options: ["A", "B"] };
    let topic: number;
    beforeEach(async () => {
      await signUp("ann", "discord-1");
      await signUp("bob", "discord-2");
      topic = await forum.insertTopic(
        "ann",
        "anime",
        "T",
        post("Hi"),
        pollInput,
      );
    });
    const opening = async () => {
      const [first] = await forum.getPosts(topic, 1);
      return first.id;
    };

    test("a removed post can't be changed or deleted, and isn't sent", async () => {
      const id = await forum.insertReply("bob", topic, post("Rude"), []);
      await forum.decidePost(id, "remove");
      await assert.rejects(forum.updatePost("bob", id, post("x")), /changed/);
      await assert.rejects(forum.deletePost("bob", id), /changed/);
      const [, reply] = await forum.getPosts(topic, 1);
      assert.deepEqual([reply.body, reply.isRemoved], ["", true]);
    });

    test("owners, admins and moderators have a badge, and nobody else", async () => {
      await pool.query(
        "insert into profile (user_id, handle, name) values ('ann', 'ann', 'Ann') on conflict do nothing",
      );
      await pool.query(
        "insert into review (user_id, media_id, kind, body) values ('ann', 1, 'anime', 'Good')",
      );
      const roles = async () => [
        await reviews.getStaffRole("ann"),
        (await forum.getPosts(topic, 1))[0].role,
        (await reviewData.getReviews(1, 1, 10))[0].role,
      ];
      assert.deepEqual(await roles(), [null, null, null]);
      assert.equal(await reviews.isModerator("ann"), false);

      await pool.query("insert into moderator (user_id) values ('ann')");
      assert.deepEqual(await roles(), Array(3).fill("moderator"));
      assert.equal(await reviews.isModerator("ann"), true);

      await pool.query("update moderator set is_admin = true");
      assert.deepEqual(await roles(), Array(3).fill("admin"));
      assert.equal(await reviews.isModerator("ann"), true);

      await pool.query("update moderator set is_owner = true");
      assert.deepEqual(await roles(), Array(3).fill("owner"));
      assert.equal(await reviews.isModerator("ann"), true);
      assert.equal(await reviews.getStaffRole("bob"), null);
    });

    test("posts are only changed or deleted by their writer", async () => {
      const id = await opening();
      await assert.rejects(forum.updatePost("bob", id, post("x")), /changed/);
      await assert.rejects(forum.deletePost("bob", id), /changed/);
      assert.equal((await forum.getPosts(topic, 1))[0].body, "Hi");
    });

    test("a closed topic takes no replies", async () => {
      await forum.setTopicFlags(topic, { isLocked: true });
      await assert.rejects(forum.insertReply("bob", topic, post("x"), []));
      assert.equal((await forum.getPosts(topic, 1)).length, 1);
    });

    test("a topic with replies stays", async () => {
      await forum.insertReply("bob", topic, post("x"), []);
      await assert.rejects(
        forum.deletePost("ann", await opening()),
        /People have replied/,
      );
    });

    test("nobody can post too fast, also after deleting", async () => {
      for (let i = 0; i < 15; i++) {
        const id = await forum.insertReply("bob", topic, post("x"), []);
        await forum.deletePost("bob", id);
      }
      await assert.rejects(
        forum.insertReply("bob", topic, post("x"), []),
        /very fast/,
      );
      for (let i = 0; i < 4; i++) {
        await forum.insertTopic("ann", "anime", "T", post("x"), null);
      }
      await assert.rejects(
        forum.insertTopic("ann", "anime", "T", post("x"), null),
        /5 topics an hour/,
      );
    });

    test("someone else's picture can't be used", async () => {
      const id = await picture("ann");
      await assert.rejects(
        forum.insertReply("bob", topic, { body: "x", images: [id] }, []),
      );
      assert.equal(await images.getImage(id), null);
    });

    test("only whoever started a poll closes it", async () => {
      const isClosed = async () =>
        (await forum.getPoll(topic, undefined))?.isClosed;
      await forum.setPollClosed("bob", topic, true);
      assert.equal(await isClosed(), false);
      await forum.setPollClosed("ann", topic, true);
      assert.equal(await isClosed(), true);
    });
  });

  /** Uploads a picture. */
  async function picture(userId: string, bytes = 3): Promise<string> {
    const saved = await images.saveImage(
      userId,
      { type: "image/gif", width: 1, height: 1 },
      Buffer.alloc(bytes, 1),
    );
    assert.ok("id" in saved);
    return saved.id;
  }

  describe("deleting what was reported", () => {
    let topic: number;
    beforeEach(async () => {
      for (const id of ["ann", "bob", "cat"]) {
        await signUp(id, `discord-${id}`);
        await pool.query(
          "insert into profile (user_id, handle, name) values ($1, $1, $1)",
          [id],
        );
      }
      topic = await forum.insertTopic(
        "ann",
        "anime",
        "Hello",
        post("Hi"),
        null,
      );
    });
    /** As the site does it. */
    const leave = async (id: string) => {
      await kept.keepReportedPosts(id);
      await deleteAccount(id);
    };
    const all = () => kept.getKeptPosts(10);
    const rude = async () => {
      const id = await forum.insertReply("bob", topic, post("Rude"), []);
      await forum.reportPost("ann", id, "abuse");
      return id;
    };
    const review = (id: string, mediaId = 1) =>
      pool.query(
        "insert into review (user_id, media_id, kind, body) values ($1, $2, 'anime', 'Bad')",
        [id, mediaId],
      );

    test("a post outlasts its writer's account, with its pictures", async () => {
      const image = await picture("bob");
      const id = await forum.insertReply(
        "bob",
        topic,
        { body: "Rude", images: [image] },
        [],
      );
      await forum.insertReply("bob", topic, post("Fine"), []);
      await forum.reportPost("ann", id, "spam");
      await forum.reportPost("cat", id, "abuse");
      await leave("bob");
      assert.equal((await forum.getPosts(topic, 1)).length, 1);
      assert.equal(await forum.countReportedPosts(), 0);
      assert.equal(await kept.countKeptPosts(), 1);
      const [item] = await all();
      assert.deepEqual(
        { ...item, id: 0 },
        {
          id: 0,
          userId: null,
          handle: null,
          name: "bob",
          isEdit: false,
          topicTitle: "Hello",
          isOpening: false,
          poll: [],
          pictures: 1,
          kind: null,
          mediaId: null,
          body: "Rude",
          reasons: ["abuse", "spam"],
          images: [{ keptPostId: item.id, id: image, width: 1, height: 1 }],
        },
      );
      assert.equal(await images.getImage(image), null);
      assert.equal((await kept.getKeptImage(image))?.data.length, 3);

      // A ban finds them again under a new account, and nobody else.
      assert.equal(await kept.banPostWriter(item.id, forGood), null);
      assert.deepEqual(await kept.getPostWriterBan(item.id), {
        ...forGood,
        isMute: false,
      });
      await signUp("bob2", "discord-bob");
      assert.equal(await reason("bob2"), "For good");
      assert.equal(await reason("ann"), undefined);

      await kept.forgetKeptPost(item.id);
      assert.deepEqual(await all(), []);
      assert.equal(await kept.getKeptImage(image), null);
      assert.match((await kept.banPostWriter(item.id, forGood))!, /isn't here/);
    });

    test("so does a review", async () => {
      await review("bob", 1);
      await review("bob", 2);
      await review("cat", 1);
      await reviews.reportReview("ann", "bob", 1, "abuse");
      await leave("bob");
      const [item, ...rest] = await all();
      assert.deepEqual(rest, []);
      assert.deepEqual(
        [item.kind, item.mediaId, item.body, item.reasons, item.topicTitle],
        ["anime", 1, "Bad", ["abuse"], null],
      );
      const { rows } = await pool.query("select user_id from review");
      assert.deepEqual(rows, [{ user_id: "cat" }]);
    });

    test("nothing is kept without an open report", async () => {
      const settled = await rude();
      await forum.decidePost(settled, "keep");
      const removed = await rude();
      await forum.decidePost(removed, "remove");
      await review("bob");
      await reviews.reportReview("ann", "bob", 1, "spam");
      await reviews.decide("bob", 1, "keep");
      // Someone else's.
      await review("cat");
      await reviews.reportReview("ann", "cat", 1, "spam");
      await leave("bob");
      assert.deepEqual(await all(), []);
      assert.equal((await reviews.getReportedReviews(10)).length, 1);
    });

    test("deleting only the post keeps a copy too, then the account", async () => {
      await forum.deletePost("bob", await rude());
      await review("bob");
      await reviews.reportReview("ann", "bob", 1, "spam");
      await reviewData.deleteReview("bob", 1);
      const writers = async () =>
        (await all()).map(({ userId, handle, name }) => [userId, handle, name]);
      assert.deepEqual(await writers(), [
        ["bob", "bob", "bob"],
        ["bob", "bob", "bob"],
      ]);
      const [{ id }] = await all();
      // With an account, they're banned the usual way.
      assert.match((await kept.banPostWriter(id, forGood))!, /isn't here/);
      assert.equal(await reason("bob"), undefined);
      await leave("bob");
      assert.deepEqual(await writers(), [
        [null, null, "bob"],
        [null, null, "bob"],
      ]);
      assert.equal(await kept.banPostWriter(id, forGood), null);
      await signUp("bob2", "discord-bob");
      assert.equal(await reason("bob2"), "For good");
    });

    test("a topic that's deleted leaves its opening post", async () => {
      const own = await forum.insertTopic(
        "bob",
        "anime",
        "Buy this",
        post("Ad"),
        null,
      );
      const [{ id }] = await forum.getPosts(own, 1);
      await forum.reportPost("ann", id, "spam");
      await forum.deletePost("bob", id);
      const [item] = await all();
      assert.deepEqual([item.topicTitle, item.isOpening], ["Buy this", true]);
    });

    test("an account that couldn't be deleted shows nothing twice", async () => {
      await rude();
      await kept.keepReportedPosts("bob");
      assert.equal(await forum.countReportedPosts(), 0);
      await kept.keepReportedPosts("bob");
      assert.equal((await all()).length, 1);
    });

    test("a moderator can't be banned by an old post", async () => {
      await rude();
      await leave("bob");
      const [{ id }] = await all();
      await signUp("bob2", "discord-bob");
      await pool.query("insert into moderator values ('bob2')");
      assert.match((await kept.banPostWriter(id, forGood))!, /Moderators/);
      assert.equal(await reason("bob2"), undefined);
    });

    test("a report that comes in while a post is deleted isn't lost", async () => {
      const id = await forum.insertReply("bob", topic, post("Rude"), []);
      const reporter = await pool.connect();
      try {
        await reporter.query("begin");
        await reporter.query(
          "insert into post_report (post_id, reporter_id, reason) values ($1, 'ann', 'abuse')",
          [id],
        );
        const deleting = forum.deletePost("bob", id);
        await setTimeout(200);
        await reporter.query("commit");
        await deleting;
      } finally {
        reporter.release();
      }
      assert.equal((await all()).length, 1);
    });

    test("what was reported stays when it's edited first", async () => {
      const [image, other] = [await picture("bob"), await picture("bob")];
      const id = await forum.insertReply(
        "bob",
        topic,
        { body: "Version 1", images: [image] },
        [],
      );
      const edit = (body: string, pictures: string[] = []) =>
        forum.updatePost("bob", id, { body, images: pictures });
      // Nobody reported it yet.
      await edit("Version 2", [image]);
      assert.deepEqual(await all(), []);
      await forum.reportPost("ann", id, "abuse");
      await edit("Nice", [other]);
      await edit("Nicer");
      // The same person sees it's still bad.
      await edit("Bad again");
      await forum.reportPost("ann", id, "abuse");
      await edit("Nicest");
      const kept1 = await all();
      assert.deepEqual(
        kept1.map((item) => [item.body, item.isEdit, item.images.length]),
        [
          ["Version 2", true, 1],
          ["Bad again", true, 0],
        ],
      );
      assert.ok(await kept.getKeptImage(image));
      await forum.deletePost("bob", id);
      const bodies = (await all()).map((item) => [item.body, item.isEdit]);
      assert.deepEqual(bodies.at(-1), ["Nicest", false]);
      assert.equal(bodies.length, 3);
    });

    test("a review and a title stay too", async () => {
      const save = (body: string) =>
        reviewData.saveReview("bob", "anime", 1, { body, hasSpoilers: false });
      await save("Fine");
      await save("Rude");
      assert.deepEqual(await all(), []);
      await reviews.reportReview("ann", "bob", 1, "abuse");
      await save("Nice");
      await save("Nicer");
      const own = await forum.insertTopic(
        "bob",
        "anime",
        "Rude title",
        post("x"),
        null,
      );
      const [{ id }] = await forum.getPosts(own, 1);
      await forum.reportPost("ann", id, "abuse");
      // Not when it's a moderator who changes it.
      await forum.renameTopic("cat", own, "Rude title?", true);
      await forum.renameTopic("bob", own, "Nice title", false);
      const seen = (await all()).map((item) => [item.body, item.topicTitle]);
      assert.deepEqual(seen, [
        ["Rude", null],
        ["x", "Rude title?"],
      ]);
    });

    test("a poll is kept with its topic", async () => {
      const own = await forum.insertTopic("bob", "anime", "T", post("Vote"), {
        question: "Who's worst?",
        options: ["Ann", "Cat"],
      });
      const [{ id }] = await forum.getPosts(own, 1);
      await forum.reportPost("ann", id, "abuse");
      await forum.deletePost("bob", id);
      assert.deepEqual((await all())[0].poll, ["Who's worst?", "Ann", "Cat"]);
    });

    test("adding a poll counts as an edit", async () => {
      const own = await forum.insertTopic("bob", "anime", "T", post("x"), null);
      const [{ id }] = await forum.getPosts(own, 1);
      await forum.reportPost("ann", id, "abuse");
      await assert.rejects(
        forum.addPoll("cat", own, { question: "Mine?", options: ["A", "B"] }),
        /can't add a poll/,
      );
      await forum.addPoll("bob", own, {
        question: "Rude?",
        options: ["A", "B"],
      });
      await forum.reportPost("ann", id, "abuse");
      const { rows } = await pool.query("select 1 from report_log");
      assert.equal(rows.length, 2);
      await forum.updatePost("bob", id, post("Nice"));
      const seen = (await all()).map((item) => [item.body, item.poll.length]);
      assert.deepEqual(seen, [
        ["x", 0],
        ["x", 3],
      ]);
    });

    test("a picture is kept for someone without any login", async () => {
      await pool.query("delete from account where user_id = 'bob'");
      const images = [await picture("bob")];
      const id = await forum.insertReply(
        "bob",
        topic,
        { body: "x", images },
        [],
      );
      await forum.reportPost("ann", id, "spam");
      await forum.deletePost("bob", id);
      assert.equal((await all())[0].images.length, 1);
    });

    test("a login that was taken off first is banned as well", async () => {
      await rude();
      await pool.query(
        "insert into account (id, user_id, provider_id, account_id) values ('spare', 'bob', 'google', 'spare')",
      );
      const { rows } = await pool.query(
        "delete from account where user_id = 'bob' and id <> 'spare' returning provider_id, account_id",
      );
      assert.equal(rows.length, 1);
      await bans.rememberLogin("bob", rows[0].provider_id, rows[0].account_id);
      await leave("bob");
      const [{ id }] = await all();
      await kept.banPostWriter(id, forGood);
      await signUp("bob2", "discord-bob");
      assert.equal(await reason("bob2"), "For good");
    });

    test("deleting what was reported doesn't allow more reports", async () => {
      const report = async () => {
        await review("bob");
        await reviews.reportReview("ann", "bob", 1, "spam");
        await reviewData.deleteReview("bob", 1);
      };
      for (let i = 0; i < 20; i++) await report();
      await assert.rejects(report(), /20 reports a day/);
      assert.equal(await kept.countKeptPosts(), 20);
      await pool.query(
        "update report_log set created_at = now() - interval '25 hours'",
      );
      await reviews.reportReview("ann", "bob", 1, "spam");
      const { rows } = await pool.query("select 1 from report_log");
      assert.equal(rows.length, 1);
    });

    test("a report that changes nothing doesn't count", async () => {
      const id = await rude();
      for (let i = 0; i < 25; i++) await forum.reportPost("ann", id, "spam");
      const { rows } = await pool.query("select 1 from report_log");
      assert.equal(rows.length, 1);
    });

    test("kept pictures can't use up the room, also with new accounts", async () => {
      const MB = 1024 * 1024;
      const removed = async (name: string, bytes: number) => {
        const image = await picture(name, bytes);
        const id = await forum.insertReply(
          name,
          topic,
          { body: "x", images: [image] },
          [],
        );
        await forum.reportPost("cat", id, "spam");
        await forum.deletePost(name, id);
      };
      const shown = async () =>
        (await all()).map((item) => [item.pictures, item.images.length]);
      await removed("bob", 20 * MB);
      await leave("bob");
      await signUp("bob2", "discord-bob");
      await removed("bob2", 11 * MB);
      assert.deepEqual(await shown(), [
        [1, 1],
        [1, 0],
      ]);
      // Someone else still has their own room, until it's all full.
      await removed("ann", 11 * MB);
      assert.deepEqual((await shown()).at(-1), [1, 1]);
      await pool.query("update kept_image set size = $1", [70 * MB]);
      await signUp("dan", "discord-dan");
      await removed("dan", 11 * MB);
      assert.deepEqual((await shown()).at(-1), [1, 0]);
      // None of that is in the way of new pictures.
      await picture("bob2", 40 * MB);
    });

    test("deleting waits for someone who reports it again", async () => {
      const id = await rude();
      await forum.decidePost(id, "keep");
      await forum.updatePost("bob", id, post("Rude again"));
      await pool.query(
        "update post set edited_at = now() + interval '1 second' where id = $1",
        [id],
      );
      await review("bob");
      await reviews.reportReview("ann", "bob", 1, "spam");
      await reviews.decide("bob", 1, "keep");
      await pool.query(
        "update review set updated_at = now() + interval '1 second'",
      );
      // Holds up the reports halfway, as another one of theirs would.
      const other = await pool.connect();
      try {
        await other.query("begin");
        await other.query(
          "select pg_advisory_xact_lock(hashtextextended('ann', 0))",
        );
        const reporting = [
          forum.reportPost("ann", id, "abuse"),
          reviews.reportReview("ann", "bob", 1, "abuse"),
        ];
        await setTimeout(200);
        const deleting = [
          forum.deletePost("bob", id),
          reviewData.deleteReview("bob", 1),
        ];
        await setTimeout(200);
        await other.query("commit");
        await Promise.all([...reporting, ...deleting]);
      } finally {
        other.release();
      }
      assert.equal((await all()).length, 2);
    });

    test("others' reported posts stay when someone leaves", async () => {
      await rude();
      const other = await forum.insertReply("cat", topic, post("Cat"), []);
      await forum.reportPost("ann", other, "spam");
      await leave("bob");
      assert.equal((await all()).length, 1);
      assert.equal(await forum.countReportedPosts(), 1);
    });

    test("deleting one leaves the other", async () => {
      const first = await rude();
      await rude();
      await forum.deletePost("bob", first);
      assert.equal((await all()).length, 1);
      assert.equal(await forum.countReportedPosts(), 1);
    });

    test("deleting a review touches no other", async () => {
      for (const [who, media] of [
        ["bob", 1],
        ["bob", 2],
        ["cat", 1],
      ] as const) {
        await review(who, media);
        await reviews.reportReview("ann", who, media, "spam");
      }
      await reviewData.deleteReview("bob", 1);
      assert.equal((await all()).length, 1);
      const { rows } = await pool.query(
        "select user_id, media_id from review order by 1, 2",
      );
      assert.deepEqual(
        rows.map((r) => `${r.user_id} ${r.media_id}`),
        ["bob 2", "cat 1"],
      );
    });

    test("a removed review stays", async () => {
      await review("bob");
      await reviews.decide("bob", 1, "remove");
      await reviewData.deleteReview("bob", 1);
      assert.equal(
        await reviewData.saveReview("bob", "anime", 1, {
          body: "Bad",
          hasSpoilers: false,
        }),
        false,
      );
      assert.equal((await reviewData.getOwnReview("bob", 1))?.isRemoved, true);
    });

    test("two kept posts don't mix", async () => {
      const ids = [];
      for (const who of ["bob", "cat"]) {
        const image = await picture(who, who === "bob" ? 3 : 4);
        const id = await forum.insertReply(
          who,
          topic,
          { body: who, images: [image] },
          [],
        );
        await forum.reportPost("ann", id, "spam");
        ids.push(image);
      }
      await pool.query(
        "update post_report set created_at = now() - interval '1 day' where post_id = (select id from post where body = 'cat')",
      );
      await leave("bob");
      await leave("cat");
      const items = await all();
      assert.deepEqual(
        items.map((i) => [i.name, i.body, i.images.map((x) => x.id)]),
        [
          ["cat", "cat", [ids[1]]],
          ["bob", "bob", [ids[0]]],
        ],
      );
      assert.equal((await kept.getKeptImage(ids[1]))?.data.length, 4);
      assert.equal((await kept.getKeptPost(items[0].id))?.name, "cat");
      await kept.banPostWriter(items[0].id, forGood);
      await signUp("cat2", "discord-cat");
      await signUp("bob2", "discord-bob");
      assert.equal(await reason("cat2"), "For good");
      assert.equal(await reason("bob2"), undefined);
      await kept.forgetKeptPost(items[1].id);
      assert.equal((await all()).length, 1);
    });

    test("a deleted topic is gone", async () => {
      const id = (await forum.getPosts(topic, 1))[0].id;
      assert.equal(await forum.deletePost("ann", id), true);
      assert.equal((await pool.query("select 1 from topic")).rowCount, 0);
    });

    test("a failed deletion shows no review twice", async () => {
      await review("bob");
      await reviews.reportReview("ann", "bob", 1, "spam");
      await kept.keepReportedPosts("bob");
      await kept.keepReportedPosts("bob");
      assert.equal((await all()).length, 1);
    });

    test("moderators see how many wait", async () => {
      await pool.query("insert into moderator values ('cat')");
      await rude();
      assert.equal(await reviews.countOpenReports("cat"), 1);
      await leave("bob");
      assert.equal(await reviews.countOpenReports("cat"), 1);
      assert.equal(await reviews.countOpenReports("ann"), null);
    });
  });

  describe("keeping a list", () => {
    const entry = { status: "watching", score: null, progress: 1 } as const;
    beforeEach(async () => {
      await signUp("ann", "discord-1");
      await signUp("bob", "discord-2");
    });

    test("deleting an entry leaves everyone else's", async () => {
      await lists.saveEntry("ann", "anime", 1, entry);
      await lists.saveEntry("ann", "anime", 2, entry);
      await lists.saveEntry("bob", "anime", 1, entry);
      await lists.deleteEntry("ann", 1);
      assert.equal(await lists.getEntry("ann", 1), null);
      assert.deepEqual(await lists.getEntry("ann", 2), entry);
      assert.deepEqual(await lists.getEntry("bob", 1), entry);
    });

    test("the last episode completes it, and there's none after", async () => {
      await lists.saveEntry("ann", "anime", 1, entry);
      const all = await Promise.all(
        [1, 2, 3, 4].map(() => lists.addProgress("ann", 1, 3)),
      );
      assert.equal(all.filter(Boolean).length, 2);
      const done = { status: "completed", score: null, progress: 3 };
      assert.deepEqual(await lists.getEntry("ann", 1), done);
    });

    test("an undo doesn't touch what changed since", async () => {
      await lists.saveEntry("ann", "anime", 1, entry);
      await lists.addProgress("ann", 1, null);
      await lists.addProgress("ann", 1, null);
      assert.equal(await lists.undoProgress("ann", 1, 2), false);
      assert.equal((await lists.getEntry("ann", 1))?.progress, 3);
      assert.equal(await lists.undoProgress("ann", 1, 3), true);
      assert.equal((await lists.getEntry("ann", 1))?.progress, 2);
    });

    const done = { status: "completed", score: 8, progress: 3 } as const;

    test("completing something saves the day, and only then", async () => {
      const day = () => lists.getFinishedOn("ann", 1);
      await lists.saveEntry("ann", "anime", 1, entry, "2026-03-01");
      assert.equal(await day(), null);
      // By tearing off the last episode, and taken back.
      await lists.addProgress("ann", 1, 3, "2026-03-02");
      assert.equal(await day(), null);
      await lists.addProgress("ann", 1, 3, "2026-03-03");
      assert.equal(await day(), "2026-03-03");
      assert.ok(await lists.undoProgress("ann", 1, 3));
      const stored = async () =>
        (await pool.query("select finished_on::text from list_entry")).rows;
      assert.deepEqual(await stored(), [{ finished_on: null }]);
      // With the form. Rating it later isn't finishing it again.
      await lists.saveEntry("ann", "anime", 1, done, "2026-03-04");
      await lists.saveEntry(
        ...(["ann", "anime", 1, { ...done, score: 9 }, "2026-05-05"] as const),
      );
      assert.equal(await day(), "2026-03-04");
      // Nor does it make up a date nobody knows.
      assert.ok(await lists.saveFinishedOn("ann", 1, null));
      await lists.saveEntry("ann", "anime", 1, done, "2026-05-05");
      assert.equal(await day(), null);
      // Starting over forgets it.
      await lists.saveFinishedOn("ann", 1, "2026-03-04");
      await lists.saveEntry("ann", "anime", 1, entry);
      assert.deepEqual(await stored(), [{ finished_on: null }]);
      // Only what's completed has one, and only one's own.
      assert.equal(await lists.saveFinishedOn("ann", 1, "2026-03-04"), false);
      await lists.saveEntry("bob", "anime", 2, done, "2026-03-04");
      assert.equal(await lists.saveFinishedOn("ann", 2, null), false);
      assert.equal(await lists.getFinishedOn("bob", 2), "2026-03-04");
    });

    test("imports fill in missing days, and keep the ones there are", async () => {
      const row = (mediaId: number, finishedOn: string | null, e = done) => ({
        mediaId,
        entry: e as typeof done | typeof entry,
        finishedOn,
        updatedAt: new Date(0),
      });
      const run = (rows: ReturnType<typeof row>[], replace: boolean) =>
        lists.saveImported("ann", "anime", rows, replace);
      const days = async () =>
        (
          await pool.query(
            "select concat_ws(' ', anime_id, score, finished_on::text) as line from list_entry order by anime_id",
          )
        ).rows.map(({ line }) => line);

      await lists.saveEntry("ann", "anime", 1, { ...done, score: 5 });
      await lists.saveFinishedOn("ann", 1, null);
      await lists.saveEntry("ann", "anime", 2, done, "2026-02-02");
      await lists.saveEntry("ann", "anime", 3, entry);
      const rows = [1, 2, 3, 4].map((id) => row(id, "2020-01-01"));
      rows.push(row(5, null), row(5, null)); // The same one twice.
      rows.push({ ...row(6, "2020-01-01"), entry });
      assert.deepEqual(await run(rows, false), {
        added: 3,
        updated: 0,
        kept: 3,
        dated: 1,
      });
      assert.deepEqual(await days(), [
        "1 5 2020-01-01",
        "2 8 2026-02-02",
        "3",
        "4 8 2020-01-01",
        "5 8",
        "6",
      ]);
      // Replacing takes over the other site's, if it has one.
      const other = [row(1, null), row(2, "2021-01-01"), row(3, "2021-01-01")];
      other.push({ ...row(4, "2021-01-01"), entry });
      assert.deepEqual(await run(other, true), {
        added: 0,
        updated: 4,
        kept: 0,
        dated: 0,
      });
      assert.deepEqual(await days(), [
        "1 8 2020-01-01",
        "2 8 2021-01-01",
        "3 8 2021-01-01",
        "4",
        "5 8",
        "6",
      ]);
    });

    test("a year has what its owner finished in it", async () => {
      const add = (user: string, id: number, day: string | null) =>
        lists
          .saveEntry(user, "anime", id, done)
          .then(() => lists.saveFinishedOn(user, id, day));
      await add("ann", 1, "2025-12-31");
      await add("ann", 2, "2026-12-31");
      await add("ann", 3, "2026-01-01");
      await add("ann", 4, null);
      await add("bob", 5, "2026-01-01");
      await lists.saveEntry("ann", "manga", 6, done, "2026-01-01");
      await lists.saveEntry("ann", "anime", 7, entry); // Still watching.
      assert.deepEqual(await lists.getFinished("ann", 2026), [
        { mediaId: 3, score: 8, progress: 3, finishedOn: "2026-01-01" },
        { mediaId: 2, score: 8, progress: 3, finishedOn: "2026-12-31" },
      ]);
      const { years, undated } = await lists.getFinishYears("ann");
      assert.deepEqual([years.sort(), undated], [[2025, 2026], 1]);
      assert.deepEqual(
        [...(await lists.getDatable("ann", 2026))],
        [
          [2, "2026-12-31"],
          [3, "2026-01-01"],
          [4, null],
        ],
      );
    });

    test("a year's streak only has the boxes its owner opened in it", async () => {
      await pool.query(`insert into loot_box (user_id, day, opened_at) values
        ('ann', '2025-12-30', now()), ('ann', '2025-12-31', now()),
        ('ann', '2026-01-01', now()), ('ann', '2026-01-02', now()),
        ('ann', '2026-01-03', null), ('ann', '2027-01-01', now()),
        ('bob', '2026-01-03', now()), ('bob', '2026-01-04', now())`);
      const { getYearStreak } = await import("./loot-data");
      assert.equal(await getYearStreak("ann", 2026), 2);
      assert.equal(await getYearStreak("ann", 2024), 0);
    });

    test("a day has 30 posters, however many are asked for at once", async () => {
      const { startPoster, POSTERS_PER_DAY } = await import("./recap-data");
      const tries = await Promise.all(
        Array.from({ length: POSTERS_PER_DAY + 5 }, () => startPoster("ann")),
      );
      assert.equal(tries.filter(Boolean).length, POSTERS_PER_DAY);
      assert.equal(await startPoster("bob"), true);
      await pool.query(
        "update recap_log set created_at = now() - interval '25 hours' where user_id = 'ann'",
      );
      assert.equal(await startPoster("ann"), true);
      const { cleanUp } = await import("./clean-up");
      await cleanUp();
      const { rows } = await pool.query(
        "select user_id from recap_log order by 1",
      );
      assert.deepEqual(rows, [{ user_id: "ann" }, { user_id: "bob" }]);
    });

    test("a long import arrives whole", async () => {
      const rows = Array.from({ length: 2500 }, (_, i) => ({
        mediaId: i + 1,
        entry,
        finishedOn: null,
        updatedAt: new Date(0),
      }));
      assert.deepEqual(await lists.saveImported("ann", "anime", rows, false), {
        added: 2500,
        updated: 0,
        kept: 0,
        dated: 0,
      });
      const { watching } = await lists.getListCounts("ann", "anime");
      assert.equal(watching, 2500);
    });
  });

  test("nobody accepts their own friend request", async () => {
    await signUp("ann", "discord-1");
    await signUp("bob", "discord-2");
    await friends.requestFriend("ann", "bob");
    await friends.acceptFriend("ann", "bob");
    assert.equal(await friends.getFriendship("ann", "bob"), "sent");
  });

  test("lists are only compared with who was asked for", async () => {
    for (const id of ["ann", "bob", "cat"]) {
      await addUser(id);
      await lists.saveEntry(id, "anime", 1, {
        status: "completed",
        score: 8,
        progress: 12,
      });
    }
    const overlaps = await friends.getOverlaps("ann", ["bob"]);
    assert.deepEqual([...overlaps.keys()], ["bob"]);
  });

  test("a login picture is only sent when it's in use", async () => {
    await addUser("ann");
    await pool.query("update \"user\" set image = 'https://x.test/1.png'");
    const shown = async (from: string) => {
      await pool.query(
        `insert into profile (user_id, handle, name, picture) values ('ann', 'ann', 'Ann', $1)
         on conflict (user_id) do update set picture = $1`,
        [from],
      );
      return (await profiles.getProfileByHandle("ann"))?.loginImage;
    };
    assert.equal(await shown("initial"), null);
    assert.equal(await shown("login"), "https://x.test/1.png");
  });

  describe("passports", () => {
    const none = () => ({ anime: [], manga: [], characters: [], voices: [] });
    const input = (values: Partial<ProfileInput> = {}): ProfileInput => ({
      handle: "ann",
      name: "Ann",
      bio: "",
      picture: { from: "initial" },
      favorites: none(),
      favoritesBefore: none(),
      isNewPicture: true,
      showList: true,
      showCollection: true,
      ...values,
    });
    const savedFavorites = async (column = "favorite_characters") => {
      const { rows } = await pool.query(
        `select ${column} as ids from profile where user_id = 'ann'`,
      );
      return rows[0].ids as number[];
    };
    const owner = {
      userId: "ann",
      joinedAt: new Date(),
      favorites: none(),
      showList: true,
      showCollection: true,
    };

    beforeEach(() => addUser("ann"));

    test("profiles from the old version of the site have no new favorites", async () => {
      await pool.query(
        "insert into profile (user_id, handle, name, favorites) values ('ann', 'ann', 'Ann', '{1,2}')",
      );
      assert.deepEqual(await savedFavorites(), []);
      assert.deepEqual(await savedFavorites("favorite_manga"), []);
      assert.deepEqual(await savedFavorites("favorite_voices"), []);
      assert.deepEqual(await savedFavorites("favorites"), [1, 2]);
    });

    test("each kind of favorite is kept apart", async () => {
      await passports.saveProfile("ann", input());
      const kinds: [FavoriteKind, string][] = [
        ["anime", "favorites"],
        ["manga", "favorite_manga"],
        ["characters", "favorite_characters"],
        ["voices", "favorite_voices"],
      ];
      for (const [index, [kind]] of kinds.entries()) {
        await passports.setFavorite("ann", kind, index + 1, true);
      }
      for (const [index, [, column]] of kinds.entries()) {
        assert.deepEqual(await savedFavorites(column), [index + 1]);
      }
    });

    test("five favorites fit, also when many are added at once", async () => {
      await passports.saveProfile("ann", input());
      const add = (id: number) =>
        passports.setFavorite("ann", "characters", id, true);
      const results = await Promise.all([1, 2, 3, 4, 5, 6, 7, 8].map(add));
      assert.equal(results.filter((result) => result === "saved").length, 5);
      assert.equal(results.filter((result) => result === "full").length, 3);
      const ids = await savedFavorites();
      assert.equal(ids.length, 5);
      // One that's there already isn't "full", and isn't added twice.
      assert.equal(await add(ids[2]), "saved");
      assert.deepEqual(await savedFavorites(), ids);
      // Taking one away keeps the order and makes room at the end.
      await passports.setFavorite("ann", "characters", ids[1], false);
      assert.equal(await add(99), "saved");
      assert.deepEqual(await savedFavorites(), [ids[0], ...ids.slice(2), 99]);
    });

    test("favorites take a profile, and only change your own", async () => {
      await addUser("bob");
      const add = () => passports.setFavorite("ann", "voices", 1, true);
      assert.equal(await add(), "no profile");
      await passports.saveProfile("ann", input());
      await passports.saveProfile("bob", input({ handle: "bob" }));
      assert.equal(await add(), "saved");
      await passports.setFavorite("bob", "voices", 1, false);
      assert.deepEqual(await savedFavorites("favorite_voices"), [1]);
      await passports.setFavorite("bob", "voices", 2, true);
      assert.deepEqual(await savedFavorites("favorite_voices"), [1]);
    });

    test("adding the same favorite at once adds it once", async () => {
      await passports.saveProfile("ann", input());
      const add = () => passports.setFavorite("ann", "characters", 7, true);
      const results = await Promise.all([add(), add(), add()]);
      assert.deepEqual(results, ["saved", "saved", "saved"]);
      assert.deepEqual(await savedFavorites(), [7]);
    });

    test("every field of a form is saved, also over an old one", async () => {
      const saved = async () => {
        const { rows } = await pool.query(
          "select name, bio, picture, show_list, show_collection from profile where user_id = 'ann'",
        );
        return Object.values(rows[0]);
      };
      const picture = { from: "character", id: 40 } as const;
      await passports.saveProfile("ann", input({ picture, showList: false }));
      assert.deepEqual(await saved(), ["Ann", "", "character:40", false, true]);
      await passports.saveProfile(
        "ann",
        input({
          name: "A",
          bio: "Hi",
          picture: { from: "login" },
          showCollection: false,
        }),
      );
      assert.deepEqual(await saved(), ["A", "Hi", "login", true, false]);
    });

    test("saving a form waits for a favorite that's being added", async () => {
      const before = { ...none(), characters: [1, 2] };
      await passports.saveProfile("ann", input({ favorites: before }));
      const other = await pool.connect();
      try {
        await other.query("begin");
        await other.query(
          "update profile set favorite_characters = '{1,2,3}' where user_id = 'ann'",
        );
        const saving = passports.saveProfile(
          "ann",
          input({
            favorites: { ...none(), characters: [2, 1] },
            favoritesBefore: before,
          }),
        );
        let isWaiting = false;
        for (let i = 0; i < 100 && !isWaiting; i++) {
          await setTimeout(20);
          const { rowCount } = await pool.query(
            "select 1 from pg_stat_activity where datname = current_database() and wait_event_type = 'Lock'",
          );
          isWaiting = rowCount !== 0;
        }
        assert.ok(isWaiting);
        await other.query("commit");
        assert.ok(await saving);
      } finally {
        await other.query("rollback");
        other.release();
      }
      assert.deepEqual(await savedFavorites(), [2, 1, 3]);
    });

    test("only a taken username is reported as one", async () => {
      await assert.rejects(passports.saveProfile("nobody", input()));
    });

    test("favorites count by kind, not by number", async () => {
      const kinds = async (favorites: ProfileInput["favorites"]) =>
        (await passports.getBadgeFacts({ ...owner, favorites }, "everyone"))
          .favoriteKinds;
      assert.equal(await kinds({ ...none(), anime: [1, 2, 3, 4] }), 1);
      const one = { anime: [1], manga: [2], characters: [3], voices: [4] };
      assert.equal(await kinds(one), 4);
    });

    test("saving a form keeps a favorite that was added meanwhile", async () => {
      const before = { ...none(), characters: [1, 2] };
      await passports.saveProfile("ann", input({ favorites: before }));
      await passports.setFavorite("ann", "characters", 3, true);
      const isSaved = await passports.saveProfile(
        "ann",
        input({
          bio: "New",
          favorites: { ...none(), characters: [2, 1] },
          favoritesBefore: before,
        }),
      );
      assert.ok(isSaved);
      assert.deepEqual(await savedFavorites(), [2, 1, 3]);
    });

    test("a username that's taken changes nothing", async () => {
      await addUser("bob");
      await passports.saveProfile("bob", input({ handle: "bob" }));
      await passports.saveProfile("ann", input({ bio: "Old" }));
      const taken = input({ handle: "bob", bio: "New" });
      assert.equal(await passports.saveProfile("ann", taken), false);
      const { rows } = await pool.query(
        "select handle, bio from profile where user_id = 'ann'",
      );
      assert.deepEqual(rows, [{ handle: "ann", bio: "Old" }]);
    });

    /** Plenty of everything for Ann, and some for Bob to not be counted. */
    async function addHistory() {
      await addUser("bob");
      for (const user of ["ann", "bob"]) {
        await pool.query(
          `insert into list_entry (user_id, anime_id, kind, status, score, progress) values
             ($1, 1, 'anime', 'completed', 8, 24), ($1, 2, 'anime', 'watching', null, 3),
             ($1, 3, 'manga', 'completed', 6, 50), ($1, 4, 'manga', 'dropped', null, 7)`,
          [user],
        );
        await pool.query(
          `insert into loot_box (user_id, day) values
             ($1, '2026-12-09'), ($1, '2026-12-20'), ($1, '2026-12-07'), ($1, '2026-12-10')`,
          [user],
        );
        await pool.query(
          `insert into loot_character (user_id, day, slot, character_id, rarity, traded_at) values
             ($1, '2026-12-20', 0, 1, 'headliner', now()), ($1, '2026-12-20', 1, 1, 'balcony', null),
             ($1, '2026-12-20', 2, 2, 'balcony', null)`,
          [user],
        );
      }
    }

    test("counts what someone did, without anyone else's", async () => {
      await addHistory();
      const { list, collection } = await passports.getBadgeFacts(
        owner,
        "everyone",
      );
      assert.deepEqual(list, {
        episodes: 27,
        chapters: 57,
        animeCompleted: 1,
        mangaCompleted: 1,
        rated: 2,
        averageScore: 7,
      });
      // The streak that's over and the traded headliner still count.
      assert.deepEqual(collection, {
        longestStreak: 3,
        characters: 2,
        headliners: 1,
      });
    });

    test("someone who did nothing yet has zeros", async () => {
      const facts = await passports.getBadgeFacts(owner, "everyone");
      assert.deepEqual(facts, {
        joinedAt: owner.joinedAt,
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
          averageScore: null,
        },
        collection: { longestStreak: 0, characters: 0, headliners: 0 },
      });
    });

    test("others don't get what's hidden, and the owner does", async () => {
      await addHistory();
      const look = async (
        showList: boolean,
        showCollection: boolean,
        viewer: "owner" | "everyone",
      ) => {
        const { list, collection }: BadgeFacts = await passports.getBadgeFacts(
          { ...owner, showList, showCollection },
          viewer,
        );
        return [list !== null, collection !== null];
      };
      for (const showList of [true, false]) {
        for (const showCollection of [true, false]) {
          assert.deepEqual(await look(showList, showCollection, "everyone"), [
            showList,
            showCollection,
          ]);
          assert.deepEqual(await look(showList, showCollection, "owner"), [
            true,
            true,
          ]);
        }
      }
    });

    test("only reviews, posts and friends that are there now count", async () => {
      const facts = async () => {
        const { reviews, posts, friends } = await passports.getBadgeFacts(
          owner,
          "everyone",
        );
        return { reviews, posts, friends };
      };
      for (const id of ["bob", "cat", "dan", "eve"]) {
        await addUser(id);
        await passports.saveProfile(id, input({ handle: id }));
      }
      await pool.query(
        `insert into review (user_id, media_id, kind, body, removed_at) values
           ('ann', 1, 'anime', 'x', null), ('ann', 2, 'anime', 'x', now()),
           ('bob', 1, 'anime', 'x', null)`,
      );
      await pool.query(
        `with topics as (
           insert into topic (board, title, removed_at) values
             ('anime', 'Open', null), ('anime', 'Removed', now())
           returning id, title
         )
         insert into post (topic_id, user_id, body, removed_at)
         select id, author, 'x', removed from topics
         cross join (values ('ann'), ('bob')) as authors (author)
         cross join (values (null::timestamptz), (now())) as states (removed)`,
      );
      await friends.requestFriend("ann", "bob");
      await friends.acceptFriend("bob", "ann");
      await friends.requestFriend("cat", "ann");
      await friends.acceptFriend("ann", "cat");
      await friends.requestFriend("dan", "ann"); // Not answered yet.
      await friends.requestFriend("eve", "bob");
      await friends.acceptFriend("bob", "eve");
      assert.deepEqual(await facts(), { reviews: 1, posts: 1, friends: 2 });
      await friends.blockPerson("cat", "ann");
      assert.equal((await facts()).friends, 1);
      // Friends who take their profile down are hidden until they're back.
      await pool.query("delete from profile where user_id = 'bob'");
      assert.equal((await facts()).friends, 0);
      await passports.saveProfile("bob", input({ handle: "bob" }));
      assert.equal((await facts()).friends, 1);
      await deleteAccount("bob");
      assert.deepEqual(await facts(), { reviews: 1, posts: 1, friends: 0 });
    });

    test("a deleted account takes its favorites with it", async () => {
      await passports.saveProfile("ann", input());
      await deleteAccount("ann");
      const { rowCount } = await pool.query("select 1 from profile");
      assert.equal(rowCount, 0);
      const facts = await passports.getBadgeFacts(owner, "everyone");
      assert.equal(facts.reviews, 0);
    });
  });

  test("planning to watch never changes an entry with more in it", async () => {
    await addUser("ann");
    await addUser("bob");
    const watching: ListEntry = { status: "watching", score: 7, progress: 3 };
    const begun: ListEntry = { status: "planning", score: null, progress: 2 };
    const rated: ListEntry = { status: "planning", score: 9, progress: 0 };
    await lists.saveEntry("ann", "anime", 1, watching);
    await lists.saveEntry("ann", "anime", 2, begun);
    await lists.saveEntry("ann", "anime", 3, rated);
    for (const id of [1, 2, 3, 4]) await lists.addPlanned("ann", "anime", id);
    await lists.addPlanned("bob", "anime", 4);
    const planned: ListEntry = { status: "planning", score: null, progress: 0 };
    const entries = (user: string) => lists.getEntries(user, [1, 2, 3, 4, 5]);
    const kept: [number, ListEntry][] = [
      [1, watching],
      [2, begun],
      [3, rated],
    ];
    assert.deepEqual(await entries("ann"), new Map([...kept, [4, planned]]));

    for (const id of [1, 2, 3, 4]) await lists.deletePlanned("ann", id);
    assert.deepEqual(await entries("ann"), new Map(kept));
    assert.deepEqual(await entries("bob"), new Map([[4, planned]]));
  });

  test("replies only notify people who want that", async () => {
    await signUp("ann", "discord-1");
    await signUp("bob", "discord-2");
    const topic = await forum.insertTopic(
      "ann",
      "anime",
      "T",
      post("Hi"),
      null,
    );
    await notices.saveSwitch("ann", "replies", false);
    await forum.insertReply("bob", topic, post("One"), []);
    assert.equal(await notices.countUnread("ann"), 0);
    await notices.saveSwitch("ann", "replies", true);
    await forum.insertReply("bob", topic, post("Two"), []);
    assert.equal(await notices.countUnread("ann"), 1);
  });

  test("new topics are only news from when someone joined", async () => {
    for (const id of ["ann", "bob", "new"]) await signUp(id);
    const start = () =>
      forum.insertTopic("ann", "anime", "T", post("Hi"), null);
    const first = await start();
    await pool.query("update \"user\" set created_at = now() where id = 'new'");
    assert.equal(await notices.countUnread("new"), 0);
    const second = await start();
    assert.equal(await notices.countUnread("new"), 1);
    assert.equal(await notices.countUnread("bob"), 2);

    // Reading one leaves the other, and they both stay in the list.
    const [{ id: read }] = await forum.getPosts(first, 1);
    await notices.markRead("bob", [read]);
    await notices.markRead("bob", [read]);
    const list = async () =>
      (await notices.getNotices("bob", 20, new Date())).map((notice) => [
        notice.kind === "reply" && notice.topicId,
        notice.isUnread,
      ]);
    assert.deepEqual(await list(), [
      [second, true],
      [first, false],
    ]);
    await notices.markAllRead("bob");
    assert.equal(await notices.countUnread("bob"), 0);
    assert.equal(await notices.countUnread("new"), 1);
    // Marking everything as read doesn't change any switch.
    assert.equal((await notices.getSwitches("bob")).topics, true);

    // Those from while they were off stay quiet, the next ones don't.
    await notices.saveSwitch("bob", "topics", false);
    await start();
    await notices.saveSwitch("bob", "topics", true);
    assert.equal(await notices.countUnread("bob"), 0);
    await start();
    // Turning them on twice doesn't mark anything as read.
    await notices.saveSwitch("bob", "topics", true);
    assert.equal(await notices.countUnread("bob"), 1);
    // Rows from when everyone got one: unread, and not a reply as well.
    await pool.query(
      `insert into notification (user_id, post_id, is_quote)
       select 'bob', max(id), false from post where is_opening`,
    );
    assert.equal(await notices.countUnread("bob"), 1);
    assert.equal((await list()).filter(([, isUnread]) => isUnread).length, 1);
    await pool.query("delete from notification where read_at is null");
    // Only what was read has a row.
    const { rows } = await pool.query(
      "select user_id, post_id from notification",
    );
    assert.deepEqual(rows, [{ user_id: "bob", post_id: read }]);
  });

  test("one person can only send so many friend requests a day", async () => {
    await signUp("ann");
    const people = Array.from({ length: 22 }, (_, i) => `p${i}`);
    for (const id of people) await signUp(id);
    // Taking them back doesn't make room.
    for (const id of people.slice(0, 19)) {
      await friends.requestFriend("ann", id);
      await friends.removeFriend("ann", id);
    }
    // Neither does sending many at once.
    const sent = await Promise.allSettled(
      ["p19", "p20", "p21"].map((id) => friends.requestFriend("ann", id)),
    );
    assert.equal(sent.filter(({ status }) => status === "fulfilled").length, 1);
    const { rows } = await pool.query("select 1 from friendship");
    assert.equal(rows.length, 1);
    // Saying yes to someone else's still works, also by asking back.
    await friends.requestFriend("p0", "ann");
    assert.equal(await friends.requestFriend("ann", "p0"), true);
    assert.equal(await friends.getFriendship("ann", "p0"), "friends");
    // Others have a limit of their own, and it's over after a day.
    await friends.requestFriend("p1", "p2");
    await pool.query(
      "update request_log set created_at = now() - interval '25 hours'",
    );
    await friends.requestFriend("ann", "p3");
  });

  test("a build notices migrations that weren't run", async () => {
    const { missingMigrations } =
      await import("../../scripts/check-database.mjs");
    assert.deepEqual(await missingMigrations(pool), []);
    const client = await pool.connect();
    try {
      await client.query("begin");
      const { rowCount } = await client.query(
        `delete from drizzle.__drizzle_migrations where created_at =
           (select max(created_at) from drizzle.__drizzle_migrations)`,
      );
      assert.equal(rowCount, 1);
      const missing = await missingMigrations(client);
      assert.equal(missing.length, 1);
      assert.match(missing[0], /^\d{4}_\w+$/);
    } finally {
      await client.query("rollback");
      client.release();
    }
  });

  test("only a build for the live site stops without its migrations", async (t) => {
    const { rows } = await pool.query("select current_database() as name");
    const own = new URL(process.env.DATABASE_URL!);
    assert.equal(own.pathname, `/${rows[0].name}`);
    const empty = new URL(own);
    empty.pathname += "_empty"; // Without any of our tables.
    await pool.query(`create database ${empty.pathname.slice(1)}`);
    t.after(() =>
      pool.query(`drop database ${empty.pathname.slice(1)} with (force)`),
    );
    const build = (url: string, env: string) =>
      spawnSync(process.execPath, ["scripts/check-database.mjs"], {
        env: { ...process.env, DATABASE_URL: url, VERCEL_ENV: env },
        encoding: "utf8",
        timeout: 30_000,
      });
    assert.equal(build(own.href, "production").status, 0);
    const stopped = build(empty.href, "production");
    assert.equal(stopped.status, 1);
    assert.match(stopped.stderr, /still needs: 0000_/);
    assert.equal(build(empty.href, "preview").status, 0);
    for (const url of [
      "postgres://a:MYPASSWORD@localhost:1/x",
      "postgres://a:MYPASSWORD@[/x",
    ]) {
      const offline = build(url, "production");
      assert.equal(offline.status, 0);
      assert.match(offline.stderr, /Could not check/);
      assert.doesNotMatch(offline.stderr, /MYPASSWORD/);
    }
    const { scripts } = JSON.parse(readFileSync("package.json", "utf8"));
    assert.match(scripts.build, /^node scripts\/check-database\.mjs && /);
  });

  test("nobody sees the list of someone who hides it", async () => {
    const { getListOwner } = await import("./profile-data");
    await signUp("ann");
    assert.equal(await getListOwner("ann"), null);
    await pool.query(
      "insert into profile (user_id, handle, name) values ('ann', 'ann', 'Ann')",
    );
    assert.equal((await getListOwner("ann"))?.userId, "ann");
    await pool.query("update profile set show_list = false");
    assert.equal(await getListOwner("ann"), null);
  });

  test("new people are shown around until they've done everything", async () => {
    const { getWelcome } = await import("./welcome-data");
    const getStops = async (id: string, at: Date) =>
      (await getWelcome(id, at))?.stops ?? null;
    await signUp("ann");
    await signUp("bob");
    const now = new Date();
    const none = { list: false, box: false, passport: false };
    // Everyone in these tests has been here for a year.
    assert.equal(await getStops("ann", now), null);
    await pool.query('update "user" set created_at = now()');
    assert.deepEqual(await getStops("ann", now), none);
    await pool.query(
      "insert into list_entry (user_id, anime_id, status) values ('ann', 1, 'planning')",
    );
    // A day with only gifts isn't an opened box.
    await pool.query("insert into loot_box values ('ann', '2026-12-02', null)");
    assert.deepEqual(await getStops("ann", now), { ...none, list: true });
    await pool.query("insert into loot_box values ('ann', '2026-12-01')");
    assert.deepEqual(await getStops("ann", now), {
      ...none,
      list: true,
      box: true,
    });
    assert.deepEqual(await getStops("bob", now), none);
    await pool.query(
      `insert into profile (user_id, handle, name) values ('ann', 'ann', 'Ann')
       on conflict do nothing`,
    );
    assert.equal(await getStops("ann", now), null);
    // The name they chose, not the one from their login.
    await pool.query("update profile set name = 'Annie' where user_id = 'ann'");
    await pool.query("delete from loot_box where user_id = 'ann'");
    assert.equal((await getWelcome("ann", now))?.name, "Annie");
    // Whoever has been here for a while knows their way around.
    const later = new Date(now.getTime() + 31 * 86_400_000);
    assert.equal(await getStops("bob", later), null);
    assert.equal(await getStops("nobody", now), null);
  });

  test("expired sign-ins and old counts are deleted", async () => {
    await signUp("ann");
    await pool.query(`
      insert into session (id, user_id, token, expires_at, updated_at) values
        ('old', 'ann', 'a', now() - interval '1 minute', now()),
        ('new', 'ann', 'b', now() + interval '1 day', now())`);
    for (const table of ["report_log", "request_log"]) {
      await pool.query(
        `insert into ${table} (user_id, created_at) values
           ('ann', now() - interval '25 hours'), ('ann', now())`,
      );
    }
    const { cleanUp } = await import("./clean-up");
    await cleanUp();
    const left = await pool.query("select id from session");
    assert.deepEqual(left.rows, [{ id: "new" }]);
    for (const table of ["report_log", "request_log"]) {
      const { rows } = await pool.query(`select 1 from ${table}`);
      assert.equal(rows.length, 1, table);
    }
  });

  test("new accounts can't use up the room for pictures", async () => {
    const MB = 1024 * 1024;
    const upload = async (id: string, bytes: number) => {
      const saved = await images.saveImage(
        id,
        { type: "image/gif", width: 1, height: 1 },
        Buffer.alloc(bytes, 1),
      );
      return "error" in saved ? saved.error : "ok";
    };
    for (const id of ["ann", "old", "new"]) await signUp(id);
    const join = () =>
      pool.query("update \"user\" set created_at = now() where id <> 'old'");
    await join();
    assert.equal(await upload("new", 9 * MB), "ok");
    assert.match(await upload("new", 2 * MB), /10 MB/);
    assert.equal(await upload("old", 11 * MB), "ok");
    // All new accounts together have a limit too, which others don't share.
    await signUp("many");
    await join();
    await pool.query("update image set size = $1 where user_id = 'new'", [
      99 * MB,
    ]);
    assert.match(await upload("many", 2 * MB), /no room/);
    assert.equal(await upload("old", 2 * MB), "ok");
    // Unless what's in the way was never sent, an hour later. Pictures in a
    // post stay, and so do those of others, who have room.
    const topicId = await forum.insertTopic(
      "ann",
      "anime",
      "T",
      post("Hi"),
      null,
    );
    const [{ id: postId }] = await forum.getPosts(topicId, 1);
    const [sent, waiting] = ["sent", "waiting"];
    await pool.query(
      `insert into image (id, user_id, post_id, type, width, height, size, data, created_at)
       values ($1, 'new', $3, 'image/gif', 1, 1, 1, '', now() - interval '2 days'),
              ($2, 'old', null, 'image/gif', 1, 1, 1, '', now() - interval '2 hours')`,
      [sent, waiting, postId],
    );
    await pool.query(
      "update image set created_at = now() - interval '61 minutes' where user_id = 'new' and post_id is null",
    );
    // Their own count as well: this works the first time.
    assert.equal(await upload("new", 2 * MB), "ok");
    const left = await pool.query(
      "select id from image where size = 1 order by 1",
    );
    assert.deepEqual(left.rows, [{ id: sent }, { id: waiting }]);
    assert.equal(await upload("many", 2 * MB), "ok");
    // After a week they're like everyone else.
    await pool.query(
      "update \"user\" set created_at = now() - interval '8 days'",
    );
    assert.equal(await upload("many", 11 * MB), "ok");
  });

  test("new topics notify everyone who wants that", async () => {
    await signUp("ann", "discord-1");
    await signUp("bob", "discord-2");
    await signUp("cat", "discord-3");
    await signUp("dan", "discord-4");
    await notices.saveSwitch("cat", "topics", false);
    await friends.blockPerson("dan", "ann");
    await forum.insertTopic("ann", "anime", "T", post("Hi"), null);
    const unread = () =>
      Promise.all(["ann", "bob", "cat", "dan"].map(notices.countUnread));
    assert.deepEqual(await unread(), [0, 1, 0, 0]);
    const [notice] = await notices.getNotices("bob", 20, new Date());
    assert.ok(notice.kind === "reply");
    assert.match(notice.text, / started$/);

    // The site's own topics are too many to tell people about.
    await forum.insertEpisodeTopics([
      {
        id: 1,
        title: { romaji: "Show", english: null },
        coverImage: { extraLarge: null, color: null },
        episode: 1,
        isFinale: false,
        airingAt: 1000,
        popularity: 9000,
      },
    ]);
    assert.deepEqual(await unread(), [0, 1, 0, 0]);

    // Having the topic open counts as reading it.
    const seen = await notices.getUnseen("bob", [notice.first.postId]);
    await notices.markRead("bob", seen);
    assert.deepEqual(await unread(), [0, 0, 0, 0]);

    // Nobody hears about a topic that a moderator removed.
    await notices.saveSwitch("cat", "topics", true);
    const spam = await forum.insertTopic("bob", "anime", "S", post("S"), null);
    assert.deepEqual(await unread(), [1, 0, 1, 1]);
    await pool.query("update topic set removed_at = now() where id = $1", [
      spam,
    ]);
    assert.deepEqual(await unread(), [0, 0, 0, 0]);
  });

  describe("private messages", () => {
    beforeEach(async () => {
      for (const id of ["ann", "bob", "cat"]) {
        await signUp(id, `discord-${id}`);
        await pool.query(
          "insert into profile (user_id, handle, name) values ($1, $1, $1)",
          [id],
        );
        // Those are tested elsewhere.
        await notices.saveSwitch(id, "friends", false);
      }
      await befriend("ann", "bob");
    });

    const befriend = async (a: string, b: string) => {
      await friends.requestFriend(a, b);
      await friends.acceptFriend(b, a);
    };
    const send = (from: string, to: string, body: string) =>
      messages.insertMessage(from, to, body);
    /** What someone sees of the messages with someone else. */
    const read = async (userId: string, otherId: string) =>
      (await messages.getMessages(userId, otherId))?.messages.map(
        ({ body, isOwn }) => `${isOwn ? "me" : "them"}: ${body}`,
      );
    const unread = async (userId: string) =>
      (await messages.getConversations(userId, 1)).map((c) => [
        c.userId,
        c.unread,
      ]);
    const reported = async () =>
      (await messages.getModeratedMessages("reported", 10)).map((m) => m.body);
    const notFriends = /only write to your friends/;

    test("only the two people in a conversation can read it", async () => {
      await send("ann", "bob", "Hi");
      await send("bob", "ann", "Hey");
      assert.deepEqual(await read("ann", "bob"), ["me: Hi", "them: Hey"]);
      assert.deepEqual(await read("bob", "ann"), ["them: Hi", "me: Hey"]);
      // A friend of one of them finds nothing under either's address.
      await befriend("cat", "ann");
      for (const id of ["ann", "bob", "nobody"]) {
        assert.equal(await messages.getMessages("cat", id), null);
      }
      assert.deepEqual(await messages.getConversations("cat", 1), []);
      assert.equal(await messages.countConversations("cat"), 0);
      // Nor can they touch how far the others have read.
      await messages.markMessagesRead("cat", "ann", 2 ** 31 - 1);
      await messages.markMessagesRead("cat", "bob", 2 ** 31 - 1);
      assert.deepEqual(await unread("ann"), [["bob", 1]]);
    });

    test("only friends can write", async () => {
      await assert.rejects(send("ann", "cat", "Hi"), notFriends);
      await assert.rejects(send("ann", "nobody", "Hi"), notFriends);
      await assert.rejects(send("ann", "ann", "Hi"), notFriends);
      await friends.requestFriend("ann", "cat");
      // A request isn't enough, from either side.
      await assert.rejects(send("ann", "cat", "Hi"), notFriends);
      await assert.rejects(send("cat", "ann", "Hi"), notFriends);
      const { rows } = await pool.query("select id from conversation");
      assert.equal(rows.length, 0);
    });

    test("writing takes a public profile", async () => {
      await pool.query("delete from profile where user_id = 'ann'");
      await assert.rejects(send("ann", "bob", "Hi"), /public profile first/);
      await send("bob", "ann", "Hi");
      assert.deepEqual(await read("ann", "bob"), ["them: Hi"]);
    });

    test("former friends can read but not write", async () => {
      await send("ann", "bob", "Hi");
      await friends.removeFriend("bob", "ann");
      await assert.rejects(send("ann", "bob", "Hello?"), notFriends);
      await assert.rejects(send("bob", "ann", "Bye"), notFriends);
      assert.deepEqual(await read("ann", "bob"), ["me: Hi"]);
      assert.deepEqual(await read("bob", "ann"), ["them: Hi"]);
      await befriend("bob", "ann");
      await send("bob", "ann", "Sorry");
      assert.deepEqual(await read("ann", "bob"), ["me: Hi", "them: Sorry"]);
    });

    test("a block stops messages both ways and quiets the bell", async () => {
      await send("bob", "ann", "Hi");
      assert.equal(await notices.countUnread("ann"), 1);
      await friends.blockPerson("ann", "bob");
      await assert.rejects(send("bob", "ann", "Hello?"), notFriends);
      await assert.rejects(send("ann", "bob", "No"), notFriends);
      assert.equal(await notices.countUnread("ann"), 0);
      assert.deepEqual(await notices.getNotices("ann", 20, new Date()), []);
      const [conversation] = await messages.getConversations("ann", 1);
      assert.equal(conversation.isBlocked, true);
      assert.equal(conversation.unread, 0);
      // Nothing tells the other person.
      const [theirs] = await messages.getConversations("bob", 1);
      assert.equal(theirs.isBlocked, false);
      // Not even a friendship that shouldn't be there gets around it.
      await pool.query(
        "insert into friendship (from_id, to_id, accepted_at) values ('ann', 'bob', now())",
      );
      await assert.rejects(send("bob", "ann", "Hello?"), notFriends);
    });

    test("a block that's made while someone writes holds", async () => {
      await Promise.allSettled([
        ...Array.from({ length: 5 }, () => send("bob", "ann", "Hi")),
        friends.blockPerson("ann", "bob"),
      ]);
      const before = (await read("ann", "bob"))?.length;
      await assert.rejects(send("bob", "ann", "Hi"), notFriends);
      assert.equal((await read("ann", "bob"))?.length, before);
    });

    test("banned people can read, but not write or report", async () => {
      const { id } = await send("bob", "ann", "Hi");
      await bans.saveBan("ann", forDays(1));
      await assert.rejects(send("ann", "bob", "Hi"), /banned/);
      await assert.rejects(messages.reportMessage("ann", id, "spam"), /banned/);
      assert.deepEqual(await reported(), []);
      assert.deepEqual(await read("ann", "bob"), ["them: Hi"]);
      await send("bob", "ann", "You there?");
      await bans.deleteBan("mod", "ann");
      await send("ann", "bob", "Back");
    });

    test("two people get one conversation, whoever starts", async () => {
      await Promise.all([
        send("ann", "bob", "Hi"),
        send("bob", "ann", "Hi"),
        send("ann", "bob", "Hi"),
      ]);
      const { rows } = await pool.query("select id from conversation");
      assert.equal(rows.length, 1);
      assert.equal((await read("ann", "bob"))?.length, 3);
    });

    test("people can only send so many in 10 minutes", async () => {
      await befriend("ann", "cat");
      // All at once and to several people, so none can slip past the limit.
      const sent = await Promise.allSettled(
        Array.from({ length: 35 }, (_, index) =>
          send("ann", index % 2 ? "bob" : "cat", "Hi"),
        ),
      );
      const refused = sent.filter(({ status }) => status === "rejected");
      assert.equal(refused.length, 5);
      await assert.rejects(send("ann", "bob", "Hi"), /very fast/);
      // The others aren't held back by it.
      await send("bob", "ann", "Slow down");
      await pool.query(
        "update message set created_at = now() - interval '11 minutes'",
      );
      await send("ann", "bob", "Sorry");
    });

    test("long conversations load in parts", async () => {
      await send("ann", "bob", "0");
      await pool.query(
        "insert into message (conversation_id, user_id, body) select id, 'ann', n from conversation, generate_series(1, 70) n",
      );
      const latest = await messages.getMessages("bob", "ann");
      assert.equal(latest?.messages.length, 50);
      assert.equal(latest.messages.at(-1)?.body, "70");
      assert.equal(latest.hasOlder, true);
      const first = latest.messages[0].id;
      const older = await messages.getMessages("bob", "ann", first);
      assert.equal(older?.messages.length, 21);
      assert.equal(older.messages[0].body, "0");
      assert.equal(older.hasOlder, false);
      assert.equal(await messages.getMessages("cat", "ann", first), null);
    });

    test("the newest conversation comes first", async () => {
      await befriend("ann", "cat");
      await send("bob", "ann", "1");
      await send("cat", "ann", "2");
      await send("cat", "ann", "3");
      assert.deepEqual(await unread("ann"), [
        ["cat", 2],
        ["bob", 1],
      ]);
      const { id } = await send("ann", "bob", "4");
      await messages.markMessagesRead("ann", "bob", id);
      assert.deepEqual(await unread("ann"), [
        ["bob", 0],
        ["cat", 2],
      ]);
    });

    test("the bell has one line per conversation, until it's opened", async () => {
      await befriend("ann", "cat");
      const first = await send("bob", "ann", "1");
      const second = await send("bob", "ann", "2");
      await send("cat", "ann", "3");
      const lines = async () =>
        (await notices.getNotices("ann", 20, new Date())).map(
          ({ title, isUnread }) => `${title} ${isUnread}`,
        );
      assert.deepEqual(await lines(), ["cat true", "bob true"]);
      assert.equal(await notices.countUnread("ann"), 2);
      assert.equal(await notices.countUnread("bob"), 0);
      // What came in after they looked is still news.
      await messages.markMessagesRead("ann", "bob", first.id);
      assert.equal(await notices.countUnread("ann"), 2);
      await messages.markMessagesRead("ann", "bob", second.id);
      assert.deepEqual(await lines(), ["cat true", "bob false"]);
      // An older page that's still open takes nothing back.
      await messages.markMessagesRead("ann", "bob", first.id);
      // Clearing the bell doesn't make a message read.
      await messages.clearMessageNotices("ann");
      assert.equal(await notices.countUnread("ann"), 0);
      assert.deepEqual(await unread("ann"), [
        ["cat", 1],
        ["bob", 0],
      ]);
      await send("bob", "ann", "4");
      assert.deepEqual(await lines(), ["bob true", "cat false"]);
    });

    test("messages only notify people who want that", async () => {
      await notices.saveSwitch("ann", "messages", false);
      await send("bob", "ann", "Hi");
      assert.equal(await notices.countUnread("ann"), 0);
      assert.deepEqual(await unread("ann"), [["bob", 1]]);
      await notices.saveSwitch("ann", "messages", true);
      await send("bob", "ann", "Hi");
      assert.equal(await notices.countUnread("ann"), 1);
    });

    test("only whoever got a message can report it", async () => {
      await pool.query("insert into moderator (user_id) values ('cat')");
      const secret = await send("bob", "ann", "Secret");
      const rude = await send("bob", "ann", "Rude");
      await messages.reportMessage("bob", rude.id, "abuse"); // Their own.
      await messages.reportMessage("cat", rude.id, "abuse"); // Not in it.
      await messages.reportMessage("ann", 2 ** 31 - 1, "abuse");
      assert.deepEqual(await reported(), []);
      assert.equal(await reviews.countOpenReports("cat"), 0);

      // Ending the friendship doesn't take that away.
      await friends.blockPerson("ann", "bob");
      await messages.reportMessage("ann", rude.id, "abuse");
      await messages.reportMessage("ann", rude.id, "spam");
      const [item, ...rest] = await messages.getModeratedMessages(
        "reported",
        10,
      );
      assert.equal(rest.length, 0);
      assert.equal(item.body, "Rude");
      assert.equal(item.userId, "bob");
      assert.deepEqual(
        item.reasons.map(({ reason, count }) => `${reason} ${count}`),
        ["abuse 1"],
      );
      assert.equal(await reviews.countOpenReports("cat"), 1);
      assert.equal(await reviews.countOpenReports("ann"), null);
      // Moderators can't read or remove the rest.
      assert.equal(await messages.getMessages("cat", "ann"), null);
      await messages.decideMessage(secret.id, "remove");
      assert.deepEqual(await read("ann", "bob"), [
        "them: Secret",
        "them: Rude",
      ]);
    });

    test("moderators settle a report once", async () => {
      const { id } = await send("bob", "ann", "Rude");
      await messages.reportMessage("ann", id, "abuse");
      await messages.decideMessage(id, "remove");
      assert.deepEqual(await reported(), []);
      for (const [a, b] of [
        ["ann", "bob"],
        ["bob", "ann"],
      ]) {
        const page = await messages.getMessages(a, b);
        assert.equal(page?.messages[0].body, null);
        const [conversation] = await messages.getConversations(a, 1);
        assert.equal(conversation.last.body, null);
        assert.equal(conversation.unread, 0);
      }
      const removed = await messages.getModeratedMessages("removed", 10);
      assert.deepEqual(
        removed.map(({ body }) => body),
        ["Rude"],
      );
      await messages.decideMessage(id, "restore");
      assert.deepEqual(await read("ann", "bob"), ["them: Rude"]);
      await messages.reportMessage("ann", id, "abuse");
      assert.deepEqual(await reported(), []);
    });

    test("reported messages count towards the daily limit", async () => {
      const { id } = await send("bob", "ann", "0");
      await pool.query(
        "insert into message (conversation_id, user_id, body) select id, 'bob', n from conversation, generate_series(1, 20) n",
      );
      const { rows } = await pool.query(
        "select id from message where id <> $1 order by id",
        [id],
      );
      for (const row of rows) {
        await messages.reportMessage("ann", row.id, "spam");
      }
      await assert.rejects(
        messages.reportMessage("ann", id, "spam"),
        /20 reports a day/,
      );
    });

    test("deleting an account deletes its conversations", async () => {
      await befriend("ann", "cat");
      const { id } = await send("bob", "ann", "Hi");
      await send("ann", "bob", "Hey");
      await send("ann", "cat", "Hi");
      await messages.reportMessage("ann", id, "spam");
      await deleteAccount("bob");
      assert.equal(await messages.getMessages("ann", "bob"), null);
      assert.deepEqual(await unread("ann"), [["cat", 0]]);
      assert.equal(await notices.countUnread("ann"), 0);
      assert.deepEqual(await reported(), []);
      const { rows } = await pool.query("select body from message");
      assert.equal(rows.length, 1);
    });

    /** As the site does it. */
    const leave = async (id: string) => {
      await messages.keepReportedMessages(id);
      await deleteAccount(id);
    };
    const kept = () => messages.getKeptMessages(10);

    test("a reported message outlasts its writer's account", async () => {
      const { id } = await send("bob", "ann", "Rude");
      await send("bob", "ann", "Not reported");
      const settled = await send("bob", "ann", "Settled");
      await messages.reportMessage("ann", id, "abuse");
      await messages.reportMessage("ann", settled.id, "spam");
      await messages.decideMessage(settled.id, "remove");
      await leave("bob");
      assert.equal(await messages.getMessages("ann", "bob"), null);
      assert.deepEqual(await reported(), []);
      assert.deepEqual(await kept(), [
        {
          id,
          userId: null,
          handle: null,
          name: "bob",
          body: "Rude",
          reason: "abuse",
        },
      ]);
      assert.equal(await messages.countReportedMessages(), 1);

      // A ban finds them again under a new account, and nobody else.
      await messages.banWriter(id, forGood);
      await signUp("bob2", "discord-bob");
      assert.equal(await reason("bob2"), "For good");
      assert.equal(await reason("ann"), undefined);

      await messages.decideMessage(id, "keep");
      assert.deepEqual(await kept(), []);
      assert.equal(await messages.countReportedMessages(), 0);
      await assert.rejects(messages.banWriter(id, forGood), /isn't here/);
    });

    test("banning a deleted account reaches one they already made", async () => {
      const { id } = await send("bob", "ann", "Rude");
      await messages.reportMessage("ann", id, "abuse");
      await leave("bob");
      await signUp("bob2", "discord-bob");
      await bans.saveBan("bob2", forDays(1));
      await messages.banWriter(id, forGood);
      assert.equal(await reason("bob2"), "For good");
      const { rows } = await pool.query("select user_id from ban");
      assert.deepEqual(rows, [{ user_id: "bob2" }]);
    });

    test("a report outlasts whoever sent it, then the writer too", async () => {
      const { id } = await send("bob", "ann", "Rude");
      await messages.reportMessage("ann", id, "abuse");
      await leave("ann");
      const [item] = await kept();
      assert.deepEqual([item.userId, item.handle], ["bob", "bob"]);
      await pool.query("update profile set name = 'Rob' where handle = 'bob'");
      await leave("bob");
      const [later] = await kept();
      assert.deepEqual([later.userId, later.name], [null, "Rob"]);
      await messages.banWriter(id, forGood);
      await signUp("bob2", "discord-bob");
      assert.equal(await reason("bob2"), "For good");
    });

    test("an account that couldn't be deleted shows nothing twice", async () => {
      const { id } = await send("bob", "ann", "Rude");
      await messages.reportMessage("ann", id, "abuse");
      await messages.keepReportedMessages("bob");
      assert.deepEqual([await kept(), await reported()], [[], ["Rude"]]);
      assert.equal(await messages.countReportedMessages(), 1);
      // Settled now, so it doesn't come back later.
      await messages.decideMessage(id, "remove");
      await leave("bob");
      assert.deepEqual(await kept(), []);
    });

    /** Bob writes something that gets reported, then leaves. */
    const reportAndLeave = async () => {
      const { id } = await send("bob", "ann", "Rude");
      await messages.reportMessage("ann", id, "abuse");
      await leave("bob");
      return id;
    };

    test("moderators see a ban that a deleted account had", async () => {
      await send("bob", "ann", "Hi");
      const { id } = await send("bob", "ann", "Rude");
      await messages.reportMessage("ann", id, "abuse");
      await bans.saveBan("bob", forGood);
      await leave("bob");
      assert.deepEqual(await messages.getWriterBan(id), {
        ...forGood,
        isMute: false,
      });
      assert.equal(await messages.getWriterBan(id + 1), null);
    });

    test("only writers without an account are banned by message", async () => {
      const { id } = await send("bob", "ann", "Rude");
      await messages.reportMessage("ann", id, "abuse");
      await leave("ann");
      await assert.rejects(messages.banWriter(id, forGood), /isn't here/);
      assert.equal(await reason("bob"), undefined);
    });

    test("a moderator can't be banned by an old message", async () => {
      const id = await reportAndLeave();
      await signUp("bob2", "discord-bob", "google-bob");
      await pool.query("insert into moderator values ('bob2')");
      await assert.rejects(messages.banWriter(id, forGood), /Moderators/);
      assert.equal(await reason("bob2"), undefined);
    });

    test("without logins, a writer can't be banned", async () => {
      const id = await reportAndLeave();
      await pool.query("update kept_message set logins = '{}'");
      await assert.rejects(messages.banWriter(id, forGood), /their logins/);
    });

    test("a new account can't drop the login that is banned", async () => {
      const id = await reportAndLeave();
      await signUp("bob2", "discord-bob", "google-bob");
      await messages.banWriter(id, forGood);
      await bans.followBan("bob2"); // As lib/auth.ts does before taking it off.
      await disconnect("bob2", "discord-bob");
      assert.equal(await reason("bob2"), "For good");
    });

    test("removing a message whose writer just left keeps the copy", async () => {
      const id = await reportAndLeave();
      await messages.decideMessage(id, "remove");
      assert.equal((await kept()).length, 1);
      await messages.decideMessage(id, "keep");
      assert.deepEqual(await kept(), []);
    });

    test("trying again doesn't send a message twice", async () => {
      const first = await messages.insertMessage("ann", "bob", "Hi", "k1");
      const again = await messages.insertMessage("ann", "bob", "Hi", "k1");
      assert.equal(again.id, first.id);
      await Promise.all(
        [1, 2, 3].map(() => messages.insertMessage("ann", "bob", "Yo", "k2")),
      );
      // Keys are each person's own.
      await messages.insertMessage("bob", "ann", "Hey", "k1");
      assert.deepEqual(await read("ann", "bob"), [
        "me: Hi",
        "me: Yo",
        "them: Hey",
      ]);
    });
  });

  describe("notifying about anime", () => {
    const now = new Date();
    const airing = (
      id: number,
      episode: number,
      hoursFromNow: number,
    ): Airing => ({
      id,
      title: { romaji: `Anime ${id}`, english: null },
      coverImage: { extraLarge: null, color: null },
      episode,
      isFinale: false,
      airingAt: Math.floor(now.getTime() / 1000 + hoursFromNow * 3600),
      popularity: 10,
    });
    const notify = (airings: Airing[], fresh = airings) =>
      airingNotices.notifyAirings({
        getSchedule: async () => airings,
        getFreshSchedule: async () => fresh,
        now,
      });
    const age = (by: string) =>
      pool.query(
        "update airing_notification set created_at = now() - $1::interval",
        [by],
      );
    const lines = async (id: string) =>
      (await notices.getNotices(id, 20, now)).map((notice) =>
        notice.kind === "upcoming"
          ? `${notice.title} ${notice.text}`
          : notice.title,
      );
    const list = (user: string, id: number, status: ListEntry["status"]) =>
      lists.saveEntry(user, "anime", id, { status, score: null, progress: 0 });

    beforeEach(async () => {
      await signUp("ann", "discord-1");
      await signUp("bob", "discord-2");
    });

    test("tells planners about starts, once", async () => {
      await list("ann", 1, "planning");
      await list("bob", 1, "watching");
      const airings = [airing(1, 1, 5), airing(1, 1, 5), airing(1, 2, 6)];
      const counts = await Promise.all([notify(airings), notify(airings)]);
      assert.equal(counts[0] + counts[1], 1);
      assert.equal(await notify(airings), 0);
      assert.deepEqual(await lines("ann"), ["Anime 1 starts in 5h 0m"]);
      assert.deepEqual(await lines("bob"), []);
    });

    test("leaves out what's out, far off, or not on the list that way", async () => {
      for (const id of [1, 2, 3]) await list("ann", id, "planning");
      await list("ann", 4, "watching");
      await list("ann", 5, "paused");
      const airings = [
        airing(1, 1, -1), // Out.
        airing(2, 1, 25), // Far off.
        airing(3, 2, 1), // Not the first.
        airing(4, 1, 1),
        airing(5, 1, 1),
      ];
      assert.equal(await notify(airings), 0);
    });

    test("the switch turns them off", async () => {
      await list("ann", 1, "planning");
      await list("bob", 1, "planning");
      await notices.saveSwitch("ann", "upcoming", false);
      assert.deepEqual(await notices.getSwitches("ann"), {
        upcoming: false,
        replies: true,
        topics: true,
        friends: true,
        messages: true,
      });
      await notify([airing(1, 1, 2)]);
      assert.deepEqual(await lines("ann"), []);
      assert.deepEqual(await lines("bob"), ["Anime 1 starts in 2h 0m"]);
    });

    test("only asks AniList again when there's news for someone", async () => {
      const getFreshSchedule = mock.fn(async () => [airing(1, 1, 5)]);
      const run = () =>
        airingNotices.notifyAirings({
          getSchedule: async () => [airing(1, 1, 5)],
          getFreshSchedule,
          now,
        });
      await run();
      assert.equal(getFreshSchedule.mock.callCount(), 0);
      await list("ann", 1, "planning");
      await run();
      await run();
      assert.equal(getFreshSchedule.mock.callCount(), 1);
    });

    test("follows changes of plans", async () => {
      await list("ann", 1, "planning");
      await list("ann", 2, "planning");
      // The timetable from before says it's soon, but it was postponed.
      assert.equal(await notify([airing(1, 1, 5)], [airing(1, 1, 50)]), 0);
      await notify([airing(2, 1, 3)]);
      // The timetable can still be from before that notice.
      await notify([airing(2, 1, 48)]);
      assert.deepEqual(await lines("ann"), ["Anime 2 starts in 3h 0m"]);
      await age("3 hours");
      await notify([airing(2, 1, 48)]);
      assert.deepEqual(await lines("ann"), ["Anime 2 starts in 2d 0h"]);
    });

    test("tells people again about a start that left the timetable", async () => {
      await list("ann", 1, "planning");
      await list("bob", 2, "planning");
      await notify([airing(1, 1, 5), airing(2, 1, 20)]);
      await notify([airing(3, 1, 30)]); // Too soon to tell.
      await age("3 hours");
      await notify([]); // AniList has trouble.
      assert.equal((await lines("ann")).length, 1);
      await notify([airing(3, 1, 10)]); // Cut short before Bob's.
      assert.deepEqual(await lines("ann"), []);
      assert.deepEqual(await lines("bob"), ["Anime 2 starts in 20h 0m"]);
      assert.equal(await notify([airing(1, 1, 23)]), 1);
    });

    test("keeps starts right at the ends of the timetable", async () => {
      await list("ann", 1, "planning");
      await list("bob", 2, "planning");
      await notify([airing(1, 1, 5), airing(2, 1, 20)]);
      await age("3 hours");
      // The timetable starts at midnight UTC, and leaves that moment out.
      const yesterday = new Date(now.getTime() - 24 * 3_600_000);
      yesterday.setUTCHours(0, 0, 0, 0);
      await pool.query(
        "update airing_notification set airs_at = $1 where media_id = 1",
        [yesterday],
      );
      await notify([airing(3, 1, 20)]); // Cut short at the time of Bob's.
      assert.deepEqual(await lines("ann"), ["Anime 1 has started"]);
      assert.deepEqual(await lines("bob"), ["Anime 2 starts in 20h 0m"]);
    });

    test("reading an anime's news leaves the rest unread", async () => {
      for (const id of [1, 2]) await list("ann", id, "planning");
      await list("bob", 1, "planning");
      await notify([airing(1, 1, 1), airing(2, 1, 2)]);
      assert.equal(await notices.countUnread("ann"), 2);
      assert.equal(await notices.hasUnreadAirings("ann", 1), true);
      await notices.markAiringsRead("ann", 1);
      assert.equal(await notices.hasUnreadAirings("ann", 1), false);
      assert.equal(await notices.countUnread("ann"), 1);
      assert.deepEqual(await lines("ann"), [
        "Anime 2 starts in 2h 0m",
        "Anime 1 starts in 1h 0m",
      ]);
      await notices.markAiringsRead("ann");
      assert.equal(await notices.countUnread("ann"), 0);
      assert.equal(await notices.countUnread("bob"), 1);
    });

    test("forgets them after a month", async () => {
      await list("ann", 1, "planning");
      await notify([airing(1, 1, 5)]);
      await age("31 days");
      await notify([]);
      assert.deepEqual(await lines("ann"), []);
    });

    test("forgets new topics after a month, but not replies", async () => {
      const start = (title: string) =>
        forum.insertTopic("ann", "anime", title, post("Hi"), null);
      const old = await start("Old");
      await forum.insertReply("bob", old, post("Yo"), []);
      await pool.query("update post set created_at = now() - $1::interval", [
        "31 days",
      ]);
      await start("New");
      await notify([]);
      const titles = async (id: string) =>
        (await notices.getNotices(id, 20, now)).map(({ title }) => title);
      assert.deepEqual(await titles("bob"), ["New"]);
      assert.deepEqual(await titles("ann"), ["Old"]);
    });

    test("never shows the new episodes people used to hear about", async () => {
      await pool.query(
        `insert into airing_notification
           (user_id, media_id, episode, news, title, airs_at)
         values ('ann', 1, 7, 'episode', 'Anime 1', now())`,
      );
      assert.deepEqual(await lines("ann"), []);
      assert.equal(await notices.countUnread("ann"), 0);
      assert.equal(await notices.hasUnreadAirings("ann", 1), false);
    });
  });

  describe("announcing episodes", () => {
    const now = new Date();
    const airing = (id: number, hoursAgo: number): Airing => ({
      id,
      title: { romaji: `Anime ${id}`, english: null },
      coverImage: { extraLarge: null, color: null },
      episode: 2,
      isFinale: false,
      airingAt: Math.floor(now.getTime() / 1000 - hoursAgo * 3600),
      popularity: 9000,
    });
    type Sent = { channel: string; text: string; roles?: string[] };

    /**
     * Stands in for Discord, which refuses messages with the status that
     * "refuse" returns for a channel. Returns the messages that arrived.
     */
    function fakeDiscord(
      refuse: (channel: string, nth: number) => number | undefined = () =>
        undefined,
      isMember = true,
    ) {
      const sent: Sent[] = [];
      let nth = 0;
      mock.restoreAll();
      mock.method(console, "error", () => {});
      mock.method(
        globalThis,
        "fetch",
        async (url: string, init: RequestInit) => {
          if (url.startsWith("https://anistub.test/")) return new Response();
          if (/\/guilds\/\w+$/.test(url)) {
            return isMember
              ? Response.json({})
              : Response.json({ code: 50001 }, { status: 403 });
          }
          const channel = url.split("/").at(-2)!;
          const status = refuse(channel, ++nth);
          if (status === 0) throw new Error("No answer");
          const codes: Record<number, number> = { 403: 50001, 404: 10003 };
          if (status) {
            return Response.json({ code: codes[status] ?? 0 }, { status });
          }
          const body = JSON.parse(String(init.body));
          sent.push({
            channel,
            text: JSON.stringify(body.components),
            roles: body.allowed_mentions.roles,
          });
          return Response.json({});
        },
      );
      return sent;
    }
    after(() => mock.restoreAll());

    const announce = (airings: Airing[], fresh = airings) =>
      timetable.announceEpisodes({
        site: "https://anistub.test",
        botToken: "secret",
        getSchedule: async () => airings,
        getFreshSchedule: async () => fresh,
        now,
      });
    const many = (count: number) =>
      Array.from({ length: count }, (_, i) => airing(i + 1, 1));
    const names = (sent: Sent[]) =>
      sent.flatMap(({ text }) => text.match(/arriving: Anime \d+/g) ?? []);
    async function start(guild: string, hoursAgo = 24) {
      await discord.saveEpisodeChannel(guild, `${guild}-news`, `${guild}-role`);
      await pool.query(
        "update episode_channel set since = $2 where guild_id = $1",
        [guild, new Date(now.getTime() - hoursAgo * 3_600_000)],
      );
    }

    test("tells each server once, even when asked twice at the same time", async () => {
      await start("a");
      await start("b");
      const sent = fakeDiscord();
      const airings = [airing(1, 1), airing(2, 2), airing(1, 1)];
      const counts = await Promise.all([announce(airings), announce(airings)]);
      assert.equal(counts[0] + counts[1], 4);
      const all = sent.map(({ text }) => text).join();
      assert.equal(all.match(/Now arriving: Anime 1,/g)?.length, 2);
      assert.equal(all.match(/Now arriving: Anime 2,/g)?.length, 2);
      assert.deepEqual(
        [...new Set(sent.map(({ channel }) => channel))].sort(),
        ["a-news", "b-news"],
      );
      assert.equal(await announce(airings), 0);
    });

    test("links to the topic, which it opens", async () => {
      await start("a");
      const sent = fakeDiscord();
      await announce([airing(1, 1)]);
      const { rows } = await pool.query("select topic_id from episode_topic");
      assert.ok(sent[0].text.includes(`/forum/topic/${rows[0].topic_id}"`));
    });

    test("leaves out what's old, to come, or from before it was turned on", async () => {
      await start("a", 3);
      const sent = fakeDiscord();
      await announce([
        airing(1, 13),
        airing(2, 4),
        airing(3, 2),
        airing(4, -1),
      ]);
      assert.equal(sent.length, 1);
      assert.match(sent[0].text, /Anime 3/);
      assert.doesNotMatch(sent[0].text, /Anime [124]/);
      await start("a", 24);
      await announce([airing(1, 13)]);
      assert.equal(sent.length, 1);
    });

    test("many at once notify people once", async () => {
      await start("a");
      const sent = fakeDiscord();
      assert.equal(await announce(many(8)), 8);
      assert.deepEqual(
        sent.map(({ roles }) => roles),
        [["a-role"], undefined],
      );
    });

    test("tries again when Discord refuses, but not when it may have arrived", async () => {
      await start("a");
      fakeDiscord(() => 403);
      assert.equal(await announce([airing(1, 1)]), 0);
      fakeDiscord(() => 0);
      assert.equal(await announce([airing(1, 13), airing(2, 1)]), 0);
      const sent = fakeDiscord();
      assert.equal(await announce([airing(1, 1), airing(2, 1)]), 1);
      assert.match(sent[0].text, /Anime 1/);
    });

    test("carries on where Discord stopped taking messages", async () => {
      await start("a");
      const first = fakeDiscord((_, nth) => (nth === 2 ? 429 : undefined));
      assert.equal(await announce(many(14)), 6);
      const second = fakeDiscord();
      assert.equal(await announce(many(14)), 8);
      const all = names([...first, ...second]);
      assert.equal(all.length, 14);
      assert.equal(new Set(all).size, 14);
    });

    test("a message that Discord won't take doesn't hold up the rest", async () => {
      await start("a");
      const sent = fakeDiscord((_, nth) => (nth === 1 ? 400 : undefined));
      assert.equal(await announce(many(8)), 2);
      assert.deepEqual(sent[0].roles, ["a-role"]);
      assert.equal(await announce(many(8)), 0);
    });

    test("trouble in one server doesn't touch the others", async () => {
      await start("a");
      await start("b");
      const first = fakeDiscord((channel) =>
        channel === "a-news" ? 500 : undefined,
      );
      assert.equal(await announce(many(1)), 1);
      const second = fakeDiscord();
      assert.equal(await announce(many(1)), 1);
      assert.deepEqual(
        [first, second].map((sent) => sent.map(({ channel }) => channel)),
        [["b-news"], ["a-news"]],
      );
    });

    test("waits for an episode that was just postponed", async () => {
      await start("a");
      const sent = fakeDiscord();
      assert.equal(await announce([airing(1, 0.5)], [airing(1, -24)]), 0);
      assert.equal(await announce([airing(1, 0.5)]), 1);
      assert.equal(sent.length, 1);
    });

    test("moving to another channel starts over from there", async () => {
      await start("a");
      await discord.saveEpisodeChannel("a", "other", "a-role");
      const sent = fakeDiscord();
      assert.equal(await announce([airing(1, 1)]), 0);
      await pool.query(
        "update episode_channel set since = now() - interval '1 day'",
      );
      await announce([airing(1, 1)]);
      assert.deepEqual(
        sent.map(({ channel }) => channel),
        ["other"],
      );
    });

    test("forgets what it announced after a week", async () => {
      await start("a");
      fakeDiscord();
      await announce(many(2));
      await pool.query(
        `update announced_episode set announced_at = now() -
         case media_id when 1 then interval '8 days' else interval '13 hours' end`,
      );
      await announce([airing(3, 1)]);
      const { rows } = await pool.query(
        "select media_id from announced_episode order by 1",
      );
      assert.deepEqual(rows, [{ media_id: 2 }, { media_id: 3 }]);
    });

    test("teaches Discord only the commands it doesn't know", async () => {
      for (const [known, puts] of [
        [[{ name: "post", options: [{ name: "message" }] }], 1],
        // An older version, without everything that /episodes can do.
        [
          [
            ...COMMANDS.filter(({ name }) => name !== "episodes"),
            { name: "episodes", options: [{ name: "start" }] },
          ],
          1,
        ],
        [COMMANDS.filter(({ name }) => name !== "anime"), 1],
        [COMMANDS, 0],
      ] as const) {
        const methods: string[] = [];
        mock.restoreAll();
        mock.method(
          globalThis,
          "fetch",
          async (url: string, init: RequestInit) => {
            methods.push(init.method!);
            return Response.json(url.endsWith("/@me") ? { id: "1" } : known);
          },
        );
        await timetable.addMissingCommands("secret");
        assert.equal(methods.filter((it) => it === "PUT").length, puts);
      }
    });

    test("keeps servers when something else than Discord answers", async () => {
      await start("a");
      mock.restoreAll();
      mock.method(console, "error", () => {});
      for (const status of [401, 403, 404]) {
        mock.method(
          globalThis,
          "fetch",
          async () => new Response("<h1>Blocked</h1>", { status }),
        );
        assert.equal(await announce([airing(1, 1)]), 0);
      }
      assert.equal((await discord.getEpisodeChannels()).length, 1);
      const sent = fakeDiscord();
      assert.equal(await announce([airing(1, 1)]), 1);
      // The pictures couldn't be drawn before, but now they can.
      assert.match(sent[0].text, /"media"/);
    });

    test("a channel that was just chosen stays", async () => {
      await start("a");
      assert.equal(await discord.deleteEpisodeChannel("a", "old"), false);
      assert.equal(await discord.deleteEpisodeChannel("a", "a-news"), true);
    });

    test("a test shows what aired last, and doesn't count", async () => {
      await start("a");
      const sent = fakeDiscord();
      const airings = [airing(1, 30), airing(2, 13), airing(3, -1)];
      const latest = await timetable.latestEpisode({
        site: "https://anistub.test",
        botToken: "secret",
        getSchedule: async () => airings,
        now,
      });
      assert.equal(latest?.airing.id, 2);
      assert.ok(latest?.topicId && latest.picture);
      assert.equal(await announce([airing(2, 1)]), 1);
      assert.equal(sent.length, 1);
    });

    test("forgets servers that Shasho was removed from", async () => {
      await start("a");
      fakeDiscord(() => 403, false);
      await announce([airing(1, 1)]);
      assert.deepEqual(await discord.getEpisodeChannels(), []);
    });

    test("stops when the channel is gone, or when told to", async () => {
      await start("a");
      fakeDiscord(() => 404);
      await announce([airing(1, 1)]);
      assert.deepEqual(await discord.getEpisodeChannels(), []);
      await start("a");
      assert.equal(await discord.deleteEpisodeChannel("a"), true);
      assert.equal(await discord.deleteEpisodeChannel("a"), false);
    });
  });

  describe("the portrait of the month", () => {
    beforeEach(() => pool.query("truncate monthly_portrait"));

    const spotlights = (...ids: number[]) =>
      ids.map((id) => ({
        animeId: id,
        animeTitle: { english: null, romaji: `Show ${id}` },
        name: `Hero ${id}`,
        image: `https://x.test/${id}.png`,
      }));
    const shown = async (month: string, ...ids: number[]) =>
      (await portraits.getSpotlight(month, spotlights(...ids)))?.animeId;
    const saved = async () =>
      (
        await pool.query(
          "select month, anime_id from monthly_portrait order by 1",
        )
      ).rows.map((row) => `${row.month}: ${row.anime_id}`);

    test("stays when the ranks change or the anime is gone", async () => {
      const first = await portraits.getSpotlight("2026-10", spotlights(1, 2));
      assert.deepEqual(first, spotlights(1)[0]);
      for (const ids of [[2, 1], [3], []]) {
        assert.deepEqual(
          await portraits.getSpotlight("2026-10", spotlights(...ids)),
          first,
        );
      }
      assert.deepEqual(await saved(), ["2026-10: 1"]);
    });

    test("is of another anime every month of a season", async () => {
      assert.equal(await shown("2026-10", 1, 2, 3), 1);
      assert.equal(await shown("2026-11", 1, 2, 3), 2);
      assert.equal(await shown("2026-12", 2, 1, 3), 3);
      assert.equal(await shown("2027-01", 7, 8, 9), 7);
      // Older and later months don't count.
      assert.equal(await shown("2027-03", 1, 7), 1);
      assert.equal(await shown("2027-02", 1, 8), 1);
    });

    test("comes again when there are too few anime", async () => {
      assert.equal(await shown("2026-10", 1, 2), 1);
      assert.equal(await shown("2026-11", 1, 2), 2);
      assert.equal(await shown("2026-12", 2, 1), 1);
    });

    test("isn't saved until there's one", async () => {
      assert.equal(await shown("2026-10"), undefined);
      assert.deepEqual(await saved(), []);
      assert.equal(await shown("2026-10", 1), 1);
    });

    test("is the same for servers that pick at the same time", async () => {
      // Neither sees the other's, as both have looked before either saves.
      const other = await pool.connect();
      try {
        await other.query("begin");
        await other.query(
          `insert into monthly_portrait values ('2026-10', 5, '{}', 'Hero 5', 'x')`,
        );
        const ours = shown("2026-10", 1, 2);
        const isWaiting = async () =>
          (
            await pool.query(
              "select from pg_stat_activity where datname = current_database() and wait_event_type = 'Lock'",
            )
          ).rowCount;
        while (!(await isWaiting())) await setTimeout(10);
        await other.query("commit");
        assert.equal(await ours, 5);
      } finally {
        other.release();
      }
      const picks = await Promise.all(
        [1, 2, 3, 4].map((id) => shown("2026-11", id)),
      );
      assert.equal(new Set(picks).size, 1);
      assert.equal((await saved()).length, 2);
    });

    test("is a guess when the database fails", async (t) => {
      const log = t.mock.method(console, "error", () => {});
      await pool.query("alter table monthly_portrait rename to gone");
      try {
        assert.equal(await shown("2026-11", 1, 2, 3), 2);
      } finally {
        await pool.query("alter table gone rename to monthly_portrait");
      }
      assert.equal(log.mock.callCount(), 1);
    });

    test("is a guess when the database takes too long", async (t) => {
      const log = t.mock.method(console, "error", () => {});
      const other = await pool.connect();
      try {
        await other.query("begin; lock table monthly_portrait");
        assert.equal(await shown("2026-11", 1, 2, 3), 2);
      } finally {
        await other.query("rollback");
        other.release();
      }
      assert.equal(log.mock.callCount(), 1);
    });

    test("is a guess without a database", async () => {
      const url = process.env.DATABASE_URL;
      delete process.env.DATABASE_URL;
      try {
        assert.equal(await shown("2026-11", 1, 2, 3), 2);
        assert.equal(await shown("2026-11"), undefined);
      } finally {
        process.env.DATABASE_URL = url;
      }
    });
  });
});
