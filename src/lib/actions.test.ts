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
import { setTimeout } from "node:timers/promises";
import sharp from "sharp";
import { createTestDatabase, NEEDS_DATABASE } from "../../test/database";

// What people can call from their browser: whether it checks who is asking.

const SECRET = "only for tests, only for tests, 32+";

describe("server actions", NEEDS_DATABASE, () => {
  let database: Awaited<ReturnType<typeof createTestDatabase>>;
  let bans: typeof import("./ban-actions");
  let forum: typeof import("./forum-actions");
  let messages: typeof import("./message-actions");
  let profileActions: typeof import("./profile-actions");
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
  let reviews: typeof import("./review-actions");
  let friends: typeof import("./friend-actions");
  let anilist: typeof import("./anilist");
  let timetable: typeof import("../app/api/discord/timetable/route");
  let staff: typeof import("./staff-actions");
  let pictures: typeof import("./picture-actions");
  let pictureData: typeof import("./picture-data");
  let pictureRoute: typeof import("../app/api/images/profile/[id]/route");
  let gallery: typeof import("./gallery-actions");
  let galleryData: typeof import("./gallery-data");
  let galleryRoute: typeof import("../app/api/images/character/[id]/route");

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
    profileActions = await import("./profile-actions");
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
    reviews = await import("./review-actions");
    friends = await import("./friend-actions");
    anilist = await import("./anilist");
    timetable = await import("../app/api/discord/timetable/route");
    staff = await import("./staff-actions");
    pictures = await import("./picture-actions");
    pictureData = await import("./picture-data");
    pictureRoute = await import("../app/api/images/profile/[id]/route");
    gallery = await import("./gallery-actions");
    galleryData = await import("./gallery-data");
    galleryRoute = await import("../app/api/images/character/[id]/route");
  });
  after(() => database?.drop());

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

  /** What their browser sends along. */
  function signedIn(id: string) {
    const token = `token-${id}`;
    const signature = createHmac("sha256", SECRET)
      .update(token)
      .digest("base64");
    return new Headers({
      cookie: `better-auth.session_token=${encodeURIComponent(`${token}.${signature}`)}`,
    });
  }

  /** Everything after this comes from their browser. Null is signed out. */
  function as(id: string | null) {
    (globalThis as { testHeaders?: Headers }).testHeaders = id
      ? signedIn(id)
      : new Headers();
  }

  beforeEach(async () => {
    await query(
      'truncate "user", ban, kept_message, kept_post, topic, character_picture cascade',
    );
    for (const id of ["ann", "bob", "mod", "mod2"]) await addUser(id);
    await query("insert into moderator values ('mod'), ('mod2')");
  });
  afterEach(() => {
    mock.restoreAll();
    mock.timers.reset();
  });

  let ahead = 0;
  /** Moves the clock on, so that nothing is left of AniList's last minute. */
  function wait(minutes = 2) {
    mock.timers.reset();
    ahead += minutes * 60_000;
    mock.timers.enable({ apis: ["Date"], now: Date.now() + ahead });
  }

  const post = { body: "Hello", images: [] };
  const newTopic = (board = "anime") =>
    forum.startTopic(board, { title: "Hello", post, poll: null });

  for (const role of ["moderator", "admin"]) {
    test(`only moderators ban, and never each other (${role})`, async () => {
      // The other one is the opposite.
      await query("update moderator set is_admin = (user_id = 'mod') = $1", [
        role === "admin",
      ]);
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
      assert.match(other.error ?? "", /Staff can't/);
      assert.deepEqual(await bans.banPerson("bob", "day", "x"), {});
      assert.deepEqual(
        await bans.banKeptPostWriter(rows[0].id, "day", "x"),
        {},
      );
      as("bob");
      const topic = await newTopic();
      assert.match(("error" in topic && topic.error) || "", /banned/);
      as("mod");
      assert.deepEqual(await bans.unbanPerson("bob"), {});
      as("bob");
      assert.ok("href" in (await newTopic()));
    });
  }

  for (const role of ["moderator", "admin"]) {
    test(`only moderators settle reports, and staff boards are theirs (${role})`, async () => {
      // The other one is the opposite.
      await query("update moderator set is_admin = (user_id = 'mod') = $1", [
        role === "admin",
      ]);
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
  }

  /** What went wrong, or nothing. */
  const errorOf = (result: object) =>
    "error" in result ? String(result.error) : "";

  /** Adds an owner and two admins to the two moderators. */
  async function addTeam() {
    for (const id of ["owner", "admin", "admin2"]) await addUser(id);
    await query(
      `insert into moderator (user_id, is_owner, is_admin) values
         ('owner', true, false), ('admin', false, true), ('admin2', false, true)`,
    );
  }
  const roles = async () =>
    Object.fromEntries(
      (
        await query(
          `select user_id, case when is_owner then 'owner' when is_admin then 'admin' else 'moderator' end as role
           from moderator`,
        )
      ).map(({ user_id: id, role }) => [id, role]),
    );

  test("only owners choose who's staff", async () => {
    await addTeam();
    await query("delete from profile where user_id = 'owner'");
    const before = await roles();
    for (const id of [null, "ann", "mod", "admin"]) {
      as(id);
      const expected = id ? /Only owners/ : /signed out/;
      for (const result of [
        await staff.addStaffMember("bob", "admin"),
        await staff.addStaffMember("nobody", "admin"),
        await staff.addStaffMember("?", "admin"),
        await staff.addStaffMember(id ?? "bob", "admin"),
        await staff.setStaffRole("mod2", "admin"),
        await staff.setStaffRole("mod2", null),
        await staff.setStaffRole(id ?? "mod", "admin"),
        await staff.setStaffRole("owner", null),
      ]) {
        assert.match(errorOf(result), expected, `${id}`);
      }
    }
    assert.deepEqual(await roles(), before);

    as("owner");
    assert.deepEqual(await staff.addStaffMember(" @Bob ", "moderator"), {});
    assert.deepEqual(await staff.addStaffMember("ann", "admin"), {});
    assert.deepEqual(await staff.setStaffRole("mod", "admin"), {});
    assert.deepEqual(await staff.setStaffRole("admin", "moderator"), {});
    assert.deepEqual(await staff.setStaffRole("mod2", null), {});
    assert.deepEqual(await roles(), {
      ...{ owner: "owner", bob: "moderator", ann: "admin" },
      ...{ mod: "admin", admin: "moderator", admin2: "admin" },
    });
    // It counts at once.
    as("mod2");
    assert.match(errorOf(await bans.banPerson("bob", "day", "x")), /Only mod/);
  });

  test("owners aren't changed on the site, and roles have to make sense", async () => {
    await addTeam();
    await addUser("owner2");
    await query("insert into moderator values ('owner2', true)");
    const before = await roles();
    as("owner");
    for (const role of ["moderator", "admin", null] as const) {
      const other = await staff.setStaffRole("owner2", role);
      assert.match(errorOf(other), /Owners can't/);
      const own = await staff.setStaffRole("owner", role);
      assert.match(errorOf(own), /your own/);
    }
    assert.match(
      errorOf(await staff.addStaffMember("owner2", "moderator")),
      /already/,
    );
    assert.match(
      errorOf(await staff.addStaffMember("mod", "admin")),
      /already/,
    );
    assert.match(
      errorOf(await staff.setStaffRole("bob", "admin")),
      /aren't staff/,
    );
    for (const name of ["nobody", "?", "", "bob'; --"]) {
      const result = await staff.addStaffMember(name, "moderator");
      assert.match(errorOf(result), /Nobody has/, name);
    }
    for (const odd of ["owner", "toString", "", undefined, 1, {}, ["admin"]]) {
      assert.match(
        errorOf(await staff.addStaffMember("bob", odd as "admin")),
        /didn't work/,
      );
      assert.match(
        errorOf(await staff.setStaffRole("mod", odd as "admin")),
        /didn't work/,
      );
    }
    for (const odd of [undefined, null, 1, {}, ["bob"]]) {
      assert.ok(errorOf(await staff.addStaffMember(odd as string, "admin")));
      assert.ok(errorOf(await staff.setStaffRole(odd as string, "admin")));
    }
    assert.deepEqual(await roles(), before);
  });

  test("nobody becomes staff while they're banned or muted", async () => {
    await addTeam();
    as("mod");
    await bans.banPerson("bob", "forever", "x");
    as("owner");
    assert.match(
      errorOf(await staff.addStaffMember("bob", "moderator")),
      /They're banned/,
    );
    await bans.unbanPerson("bob");
    assert.deepEqual(await staff.addStaffMember("bob", "moderator"), {});
    // A mute goes on without the role, and with another one.
    assert.deepEqual(await bans.mutePerson("bob", "week", "x"), {});
    assert.deepEqual(await staff.setStaffRole("bob", "admin"), {});
    as("bob");
    assert.match(errorOf(await newTopic()), /You're muted/);
    as("owner");
    assert.deepEqual(await staff.setStaffRole("bob", null), {});
    assert.match(
      errorOf(await staff.addStaffMember("bob", "admin")),
      /still muted/,
    );
    as("bob");
    assert.match(errorOf(await newTopic()), /You're muted/);
  });

  test("only owners and admins mute staff, and never owners or themselves", async () => {
    await addTeam();
    for (const [id, target, expected] of [
      [null, "mod", /Only moderators/],
      ["ann", "mod", /Only moderators/],
      ["mod", "mod2", /Only admins/],
      ["mod", "admin", /Only admins/],
      ["mod", "owner", /Only admins/],
      ["mod", "mod", /Only admins/],
      ["admin", "owner", /Owners can't/],
      ["admin", "admin", /yourself/],
      ["owner", "owner", /yourself/],
      ["admin", "bob", /aren't staff/],
      ["owner", "bob", /aren't staff/],
      ["owner", "nobody", /deleted/],
    ] as const) {
      as(id);
      const result = await bans.mutePerson(target, "day", "x");
      assert.match(errorOf(result), expected, `${id} ${target}`);
    }
    // Being an admin or owner doesn't make a ban possible either.
    for (const id of ["admin", "owner"]) {
      as(id);
      for (const target of ["mod", "admin2", "owner"]) {
        const result = await bans.banPerson(target, "day", "x");
        assert.match(errorOf(result), /Staff can't/);
      }
    }
    as("owner");
    for (const length of ["month", "forever", "toString", null, {}]) {
      const result = await bans.mutePerson("mod", length as "day", "x");
      assert.match(errorOf(result), /how long/);
    }
    assert.match(errorOf(await bans.mutePerson("mod", "day", " ")), /Say why/);
    assert.ok(errorOf(await bans.mutePerson({} as string, "day", "x")));
    assert.equal(await count("ban"), 0);

    as("admin");
    assert.deepEqual(await bans.mutePerson("mod", "hour", "x"), {});
    assert.deepEqual(await bans.mutePerson("admin2", "day", "x"), {});
    as("owner");
    assert.deepEqual(await bans.mutePerson("admin", "week", "x"), {});
    assert.deepEqual(
      await query(
        "select user_id, is_mute, until < now() + interval '61 minutes' as is_hour from ban order by user_id",
      ),
      [
        { user_id: "admin", is_mute: true, is_hour: false },
        { user_id: "admin2", is_mute: true, is_hour: false },
        { user_id: "mod", is_mute: true, is_hour: true },
      ],
    );
  });

  test("muted staff can't lift a mute, or mute back", async () => {
    await addTeam();
    as("owner");
    await bans.mutePerson("mod", "week", "x");
    await bans.mutePerson("admin", "week", "x");
    for (const [id, target] of [
      [null, "mod"],
      ["ann", "mod"],
      ["mod", "mod"],
      ["mod2", "mod"], // Not muted, but only a moderator.
      ["admin", "admin"],
      ["admin", "mod"],
    ] as const) {
      as(id);
      assert.ok(errorOf(await bans.unbanPerson(target)), `${id} ${target}`);
    }
    as("admin");
    for (const target of ["admin2", "mod", "mod2"]) {
      const result = await bans.mutePerson(target, "hour", "x");
      assert.match(errorOf(result), /muted yourself/);
    }
    assert.equal(await count("ban"), 2);
    // They still have their other tools.
    assert.deepEqual(await bans.banPerson("bob", "day", "x"), {});
    assert.deepEqual(await bans.unbanPerson("bob"), {});

    as("admin2");
    assert.deepEqual(await bans.unbanPerson("mod"), {});
    as("owner");
    assert.deepEqual(await bans.unbanPerson("admin"), {});
    assert.equal(await count("ban"), 0);
  });

  test("a role that changed while the form was open counts", async () => {
    await addTeam();
    await query("delete from moderator where user_id = 'mod'");
    as("admin");
    assert.match(
      errorOf(await bans.mutePerson("mod", "day", "x")),
      /aren't staff any more/,
    );
    await query("update moderator set is_owner = true where user_id = 'mod2'");
    assert.match(
      errorOf(await bans.mutePerson("mod2", "day", "x")),
      /Owners can't/,
    );
    await query(
      "update moderator set is_admin = false where user_id = 'admin'",
    );
    assert.match(
      errorOf(await bans.mutePerson("admin2", "day", "x")),
      /Only admins/,
    );
    as("owner");
    await query(
      "update moderator set is_owner = false where user_id = 'owner'",
    );
    assert.match(
      errorOf(await staff.setStaffRole("mod2", null)),
      /Only owners/,
    );
    assert.equal(await count("ban"), 0);
  });

  test("muted staff can't post, nor decide on what they wrote themselves", async () => {
    await addTeam();
    await befriend("mod", "bob");
    const { id: messageId } = await messageData.insertMessage(
      "mod",
      "bob",
      "Rude",
      "key",
    );
    await messageData.reportMessage("bob", messageId, "abuse");
    await query(
      `insert into review (user_id, media_id, kind, body, removed_at) values
         ('mod', 1, 'anime', 'x', now()), ('bob', 1, 'anime', 'x', now())`,
    );
    as("bob");
    await newTopic();
    const [{ id: theirs, topic_id: theirTopic }] = await query(
      "select id, topic_id from post",
    );
    as("mod");
    await newTopic();
    const [{ id: own, topic_id: ownTopic }] = await query(
      "select id, topic_id from post where user_id = 'mod'",
    );
    const [{ id: keptId }] = await query(
      "insert into kept_post (user_id, body, is_edit, logins, reasons, reported_at) values ('mod', 'x', true, '{}', '{spam}', now()) returning id",
    );
    as("admin");
    await forum.decideOnPost(own, "remove");
    await messages.decideOnMessage(messageId, "remove");
    await bans.mutePerson("mod", "day", "x");

    as("mod");
    assert.match(errorOf(await newTopic("announcements")), /You're muted/);
    for (const [name, result] of Object.entries({
      post: await forum.decideOnPost(own, "restore"),
      message: await messages.decideOnMessage(messageId, "restore"),
      review: await reports.decideOnReview("mod", 1, "restore"),
      kept: await reports.finishKeptPost(keptId),
      topic: await forum.switchTopic(ownTopic, "pin"),
    })) {
      assert.match(errorOf(result), /someone else/, name);
    }
    assert.equal(await count("post where removed_at is not null"), 1);
    assert.equal(await count("message where removed_at is not null"), 1);
    assert.equal(await count("review where removed_at is not null"), 2);
    assert.equal(await count("kept_post"), 1);
    assert.equal(await count("topic where is_pinned"), 0);
    // What others wrote is still up to them.
    assert.deepEqual(await reports.decideOnReview("bob", 1, "restore"), {});
    assert.deepEqual(await forum.switchTopic(theirTopic, "pin"), {});
    assert.deepEqual(await forum.decideOnPost(theirs, "remove"), {});
    // As it is for whoever isn't muted.
    as("admin");
    await bans.unbanPerson("mod");
    as("mod");
    assert.deepEqual(await forum.decideOnPost(own, "restore"), {});
    assert.deepEqual(await reports.finishKeptPost(keptId), {});
  });

  for (const word of ["banned", "muted"]) {
    test(`someone who's ${word} can't do anything others would see`, async () => {
      as("bob");
      await newTopic();
      const [{ id: own, topic_id: topicId }] =
        await query("select * from post");
      as("ann");
      await newTopic();
      const [{ id: theirs }] = await query(
        "select id from post where user_id = 'ann'",
      );
      await query(
        "insert into review (user_id, media_id, kind, body) values ('ann', 1, 'anime', 'x')",
      );
      await query(
        "insert into list_entry (user_id, anime_id, status) values ('bob', 1, 'watching')",
      );
      standInForAniList();
      // Ann asks to be friends. Mod2 is one, who wrote.
      await query(
        "insert into friendship (from_id, to_id, accepted_at) values ('ann', 'bob', null), ('mod2', 'bob', now())",
      );
      as("mod2");
      const hi = await messages.sendMessage(
        "mod2",
        "bob",
        "Hi",
        crypto.randomUUID(),
      );
      const messageId = "sent" in hi ? hi.sent.id : 0;
      if (word === "banned") {
        as("mod");
        assert.deepEqual(await bans.banPerson("bob", "week", "x"), {});
      } else {
        await addUser("owner");
        await query(
          "insert into moderator (user_id, is_owner) values ('owner', true), ('bob', false)",
        );
        as("owner");
        assert.deepEqual(await bans.mutePerson("bob", "week", "x"), {});
      }
      await query("insert into uploader values ('bob')");
      const photo = await makePhoto();
      as("bob");
      const poll = { question: "Best?", options: ["A", "B"] };
      const profile = new FormData();
      for (const [key, value] of Object.entries({
        handle: "bob",
        name: "Other",
      })) {
        profile.set(key, value);
      }
      const tries = {
        reply: () => forum.reply(topicId, post, []),
        editPost: () => forum.editPost(own, post),
        editTitle: () => forum.editTitle(topicId, "Other"),
        uploadImage: () => forum.uploadImage(upload(GIF)),
        uploadPicture: () => pictures.uploadPicture(upload(photo)),
        createPoll: () => forum.createPoll(topicId, poll),
        vote: () => forum.vote(topicId, 0),
        rateEpisode: () => forum.rateEpisode(topicId, 5),
        closePoll: () => forum.closePoll(topicId, true),
        reportPost: () => forum.sendPostReport(theirs, "spam"),
        postReview: () =>
          reviews.postReview("anime", 1, {
            body: "Long enough. ".repeat(20),
            hasSpoilers: false,
          }),
        reportReview: () => reviews.sendReport("ann", 1, "spam"),
        addFriend: () => friends.changeFriend("request", "mod"),
        acceptFriend: () => friends.changeFriend("accept", "ann"),
        sendMessage: () =>
          messages.sendMessage("bob", "mod2", "Hi", crypto.randomUUID()),
        reportMessage: () => messages.sendMessageReport(messageId, "spam"),
        updateProfile: () =>
          profileActions.updateProfile({ error: "" }, profile),
        changeFavorite: () =>
          profileActions.changeFavorite("characters", 40, true),
      };
      for (const [name, attempt] of Object.entries(tries)) {
        assert.match(errorOf(await attempt()), new RegExp(word), name);
      }
      for (const table of ["post_report", "review_report", "message_report"]) {
        assert.equal(await count(table), 0, table);
      }
      assert.equal(await count("friendship"), 2);
      assert.equal(await count("friendship where accepted_at is null"), 1);
      assert.equal(await count("message"), 1);
      assert.equal(await count("profile where name = 'Other'"), 0);
      assert.equal(await count("profile_picture"), 0);
    });
  }

  const GIF = Buffer.from(
    "R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7",
    "base64",
  );
  function upload(bytes: Buffer) {
    const form = new FormData();
    form.set("file", new File([new Uint8Array(bytes)], "x.gif"));
    return form;
  }

  test("only pictures can be uploaded", async () => {
    as("ann");
    const page = Buffer.from("<script>alert(1)</script>");
    assert.ok(errorOf(await forum.uploadImage(upload(page))));
    assert.equal(await count("image"), 0);
    assert.ok("id" in (await forum.uploadImage(upload(GIF))));
  });

  test("an uploaded GIF is saved without its hidden text", async () => {
    as("ann");
    const secret = Buffer.concat([GIF, Buffer.from(";MY SECRET")]);
    assert.ok("id" in (await forum.uploadImage(upload(secret))));
    const [{ data, size }] = await query("select data, size from image");
    assert.doesNotMatch(data.toString("latin1"), /SECRET/);
    assert.equal(size, data.length);
  });

  test("signing out everywhere ends every session of that person", async () => {
    await query(
      `insert into session (id, user_id, token, expires_at)
       values ('phone', 'ann', 'phone', now() + interval '1 day')`,
    );
    as("ann");
    assert.equal((await auth.getCurrentUser())?.id, "ann");
    await accounts.signOutEverywhere();
    assert.equal(await count("session where user_id = 'ann'"), 0);
    assert.equal(await count("session where user_id = 'bob'"), 1);
  });

  test("signing out everywhere never looks like it worked when it didn't", async () => {
    as("bob");
    const log = mock.method(console, "error", () => {});
    await query("alter table session rename to away");
    try {
      await assert.rejects(accounts.signOutEverywhere(), {
        digest: /\/account\?error=sign_out_failed/,
      });
    } finally {
      await query("alter table away rename to session");
      log.mock.restore();
    }
    assert.equal(await count("session where user_id = 'bob'"), 1);
  });

  test("the welcome stays away once hidden, and never holds up the page", async () => {
    const { loadWelcome } = await import("./welcome-data");
    const { hideWelcome } = await import("./welcome-actions");
    const kept = new Map<string, { value: string }>();
    const shared = globalThis as { testCookies?: unknown };
    shared.testCookies = {
      get: (name: string) => kept.get(name),
      set: (name: string, value: string) => kept.set(name, { value }),
      getAll: () => [],
    };
    const errors = mock.method(console, "error", () => {});
    const now = new Date();
    try {
      as(null);
      assert.equal(await loadWelcome(now), null);
      await hideWelcome();
      assert.equal(kept.size, 0);

      as("ann");
      assert.deepEqual(await loadWelcome(now), {
        name: "ann",
        stops: { list: false, box: false, passport: true },
      });

      const lock = await database.pool.connect();
      try {
        await lock.query("begin; lock table list_entry");
        // Without this limit, the test would wait for its own lock.
        const late = setTimeout(5_000, "late", { ref: false });
        assert.equal(await Promise.race([loadWelcome(now), late]), null);
      } finally {
        await lock.query("rollback");
        lock.release();
      }

      await query("alter table loot_box rename to away");
      try {
        assert.equal(await loadWelcome(now), null);
        assert.ok(errors.mock.callCount() > 0);
      } finally {
        await query("alter table away rename to loot_box");
      }

      assert.ok(await loadWelcome(now));
      await hideWelcome();
      assert.equal(await loadWelcome(now), null);
      as("bob");
      assert.ok(await loadWelcome(now));
    } finally {
      delete shared.testCookies;
    }
  });

  test("a title is changed by whoever started the topic, or a moderator", async () => {
    as("bob");
    await newTopic();
    const [{ id }] = await query("select id from topic");
    const title = async () => (await query("select title from topic"))[0].title;
    as("ann");
    assert.ok(errorOf(await forum.editTitle(id, "Hacked")));
    assert.equal(await title(), "Hello");
    for (const person of ["bob", "mod"]) {
      as(person);
      await forum.editTitle(id, `By ${person}`);
      assert.equal(await title(), `By ${person}`);
    }
  });

  test("what moderators and writers decide really happens", async () => {
    await query(
      "insert into review (user_id, media_id, kind, body) values ('bob', 1, 'anime', 'x'), ('bob', 2, 'anime', 'x')",
    );
    await befriend();
    const { id: messageId } = await messageData.insertMessage(
      "bob",
      "ann",
      "Rude",
      "key",
    );
    await messageData.reportMessage("ann", messageId, "abuse");
    as("bob");
    await newTopic();
    const [{ id: postId }] = await query("select id from post");
    await forumData.reportPost("ann", postId, "spam");
    await forum.removeOwnPost(postId, "anime").catch(() => {});
    assert.equal(await count("topic"), 0);
    await reviews.removeReview(2);
    assert.equal(await count("review"), 1);
    await query(
      "insert into list_entry (user_id, anime_id, status) values ('bob', 1, 'planning')",
    );
    await lists.removeFromList(1);
    assert.equal(await count("list_entry"), 0);

    as("mod");
    const [{ id: keptId }] = await query("select id from kept_post");
    // They still have their account, so this isn't how they're banned.
    assert.ok(errorOf(await bans.banKeptPostWriter(keptId, "day", "x")));
    await reports.decideOnReview("bob", 1, "remove");
    assert.equal(await count("review where removed_at is not null"), 1);
    await reports.finishKeptPost(keptId);
    assert.equal(await count("kept_post"), 0);
    as("bob");
    await accounts.deleteAccount();
    as("mod");
    const [{ id: gone }] = await query(
      "select message_id as id from kept_message",
    );
    assert.deepEqual(await bans.banMessageWriter(gone, "week", "x"), {});
    assert.equal(await count("ban"), 1);
  });

  test("a message isn't sent as someone who signed in since", async () => {
    await befriend();
    const key = "k".repeat(20);
    as("bob");
    assert.ok(errorOf(await messages.sendMessage("ann", "bob", "Hi", key)));
    assert.ok(errorOf(await messages.sendMessage("ann", "ann", "Hi", key)));
    assert.equal(await count("message"), 0);
    assert.ok("sent" in (await messages.sendMessage("bob", "ann", "Hi", key)));
  });

  test("reviews are for what's out, by people who started it", async () => {
    standInForAniList();
    const input = { body: "Long enough. ".repeat(20), hasSpoilers: false };
    as("ann");
    assert.match(errorOf(await reviews.postReview("anime", 1, input)), /start/);
    await query(
      "insert into list_entry (user_id, anime_id, status, progress) values ('ann', 1, 'watching', 1), ('ann', 404, 'watching', 1)",
    );
    assert.match(
      errorOf(await reviews.postReview("anime", 404, input)),
      /isn't out|not out|out yet/,
    );
    assert.equal(await count("review"), 0);
    assert.deepEqual(await reviews.postReview("anime", 1, input), {});
    assert.equal(await count("review"), 1);
  });

  test("nobody can point their picture at another address", async () => {
    const answer = await auth.getAuth()!.handler(
      new Request("http://localhost:3000/api/auth/update-user", {
        method: "POST",
        headers: {
          ...Object.fromEntries(signedIn("ann")),
          "content-type": "application/json",
          origin: "http://localhost:3000",
        },
        body: JSON.stringify({ image: "https://x.test/track.png" }),
      }),
    );
    assert.equal(answer.status, 404);
    assert.equal(await count('"user" where image is not null'), 0);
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
        if (answer.status === 200) {
          // Nothing in it can ever run as a page of ours.
          assert.equal(answer.headers.get("content-type"), "image/gif");
          assert.equal(answer.headers.get("x-content-type-options"), "nosniff");
          assert.match(
            answer.headers.get("content-security-policy") ?? "",
            /sandbox/,
          );
        }
        seen.push(cache.startsWith("public") ? "public" : answer.status);
      }
      return seen;
    };
    assert.deepEqual(await inTurn(), ["public", "public", "public"]);
    await query("update post set removed_at = now()");
    assert.deepEqual(await inTurn(), [404, 404, 200]);
    await query("update post set removed_at = null");
    await query("update topic set removed_at = now()");
    assert.deepEqual(await inTurn(), [404, 404, 200]);
    await query("update topic set removed_at = null");
    await forumData.reportPost("ann", id, "abuse");
    await forumData.deletePost("bob", id);
    assert.equal(await count("image"), 0);
    assert.deepEqual(await inTurn(), [404, 404, 200]);
  });

  const makePhoto = (background = "#6fcbf6") =>
    sharp({ create: { width: 480, height: 640, channels: 3, background } })
      .webp()
      .toBuffer();
  const pictureOf = async (id: string): Promise<string> =>
    (await query("select picture from profile where user_id = $1", [id]))[0]
      ?.picture;
  /** Has someone upload a picture, and returns its id. */
  async function uploadAs(id: string) {
    as(id);
    assert.deepEqual(
      await pictures.uploadPicture(upload(await makePhoto())),
      {},
    );
    const picture = await pictureOf(id);
    assert.match(picture, /^upload:[\w-]{22}$/);
    return picture.slice("upload:".length);
  }
  const getPicture = (id: string) =>
    pictureRoute.GET(new Request("http://x/"), {
      params: Promise.resolve({ id }),
    });
  const saveForm = (values: Record<string, string>) => {
    const form = new FormData();
    for (const [key, value] of Object.entries(values)) form.set(key, value);
    return profileActions.updateProfile({ error: "" }, form).catch((error) => {
      // Going to the profile is how it says that it worked.
      if (!String(error.digest).startsWith("NEXT_REDIRECT")) throw error;
      return { error: "" };
    });
  };

  test("only owners, and people they allow, can upload a picture", async () => {
    await addTeam();
    const photo = upload(await makePhoto());
    const expected = {
      ann: /You can't/,
      mod: /You can't/,
      admin: /You can't/,
    };
    for (const [id, message] of Object.entries(expected)) {
      as(id);
      assert.match(errorOf(await pictures.uploadPicture(photo)), message, id);
    }
    as(null);
    assert.match(errorOf(await pictures.uploadPicture(photo)), /signed out/);
    assert.equal(await count("profile_picture"), 0);
    assert.equal(await count("upload_log"), 0);
    await uploadAs("owner");

    for (const id of [null, "ann", "mod", "admin"]) {
      as(id);
      const refusal = id ? /Only owners/ : /signed out/;
      assert.match(errorOf(await staff.allowUploader("ann")), refusal);
      assert.match(errorOf(await staff.stopUploader("ann")), refusal);
    }
    assert.equal(await count("uploader"), 0);
    as("owner");
    assert.deepEqual(await staff.allowUploader(" @Ann "), {});
    assert.match(errorOf(await staff.allowUploader("ann")), /already/);
    assert.match(errorOf(await staff.allowUploader("owner")), /always/);
    for (const odd of ["nobody", "", "?", "ann'; --"]) {
      assert.match(errorOf(await staff.allowUploader(odd)), /Nobody has/);
    }
    for (const odd of [undefined, null, 1, {}, ["ann"]]) {
      assert.ok(errorOf(await staff.allowUploader(odd as string)));
      assert.ok(errorOf(await staff.stopUploader(odd as string)));
    }
    const id = await uploadAs("ann");
    // Only new ones stop.
    as("owner");
    assert.deepEqual(await staff.stopUploader("ann"), {});
    as("ann");
    assert.match(errorOf(await pictures.uploadPicture(photo)), /You can't/);
    assert.equal((await getPicture(id)).status, 200);
  });

  test("a ban that comes during an upload stops it", async () => {
    await query("insert into uploader values ('ann')");
    const form = upload(await makePhoto());
    const file = form.get("file") as File;
    const read = file.arrayBuffer.bind(file);
    // Once they've been let through, but before it's saved.
    file.arrayBuffer = async () => {
      await query(
        "insert into ban (user_id, reason, logins) values ('ann', 'Rude pictures', '{}')",
      );
      return read();
    };
    as("ann");
    assert.match(errorOf(await pictures.uploadPicture(form)), /Rude pictures/);
    assert.equal(await count("profile_picture"), 0);
    assert.equal(await count("upload_log"), 1);
  });

  test("an uploaded picture shows next to their name everywhere", async () => {
    await query("insert into uploader values ('ann')");
    const id = await uploadAs("ann");
    const { pictureUrl, pictureUrls } = await import("./profile-data");
    const picture = { from: "upload", id } as const;
    const url = `/api/images/profile/${id}`;
    assert.equal(await pictureUrl(picture, "login.png"), url);
    assert.deepEqual(
      await pictureUrls([
        { picture, loginImage: "login.png" },
        { picture: { from: "initial" }, loginImage: "login.png" },
      ]),
      [url, null],
    );
    const { headers } = await getPicture(id);
    assert.equal(headers.get("content-type"), "image/webp");
    assert.equal(headers.get("x-content-type-options"), "nosniff");
    // Not for longer, or it would stay up after it's removed.
    assert.match(headers.get("cache-control")!, /s-maxage=3600$/);
  });

  test("only real, still pictures are taken, up to 20 a day", async () => {
    await query("insert into uploader values ('ann')");
    as("ann");
    for (const odd of [
      GIF,
      Buffer.from("<script>alert(1)</script>".repeat(9)),
      Buffer.alloc(3 * 1024 * 1024),
    ]) {
      assert.ok(errorOf(await pictures.uploadPicture(upload(odd))));
    }
    for (const odd of [new FormData(), undefined, null, "x", {}]) {
      const result = await pictures.uploadPicture(odd as FormData);
      assert.match(errorOf(result), /didn't work/);
    }
    assert.equal(await count("profile_picture"), 0);
    // The two that were small enough to open count.
    assert.equal(await count("upload_log"), 2);
    const starts = await Promise.all(
      Array.from({ length: 25 }, () => pictureData.startUpload("ann")),
    );
    assert.equal(starts.filter((refusal) => refusal === null).length, 18);
    const result = await pictures.uploadPicture(upload(await makePhoto()));
    assert.match(errorOf(result), /20 pictures a day/);
    await query(
      "update upload_log set created_at = now() - interval '25 hours'",
    );
    await uploadAs("ann");
  });

  test("a new picture replaces the old one, also when many come at once", async () => {
    await query("insert into uploader values ('ann'), ('bob')");
    const first = await uploadAs("ann");
    const second = await uploadAs("ann");
    const bobs = await uploadAs("bob");
    assert.notEqual(first, second);
    assert.equal((await getPicture(first)).status, 404);
    const answer = await getPicture(second);
    assert.equal(answer.status, 200);
    assert.equal(answer.headers.get("content-type"), "image/webp");
    assert.equal(answer.headers.get("x-content-type-options"), "nosniff");
    assert.match(answer.headers.get("content-security-policy")!, /sandbox/);
    for (const odd of ["", "x", "../ann", `${second}'`, "A".repeat(22)]) {
      assert.equal((await getPicture(odd)).status, 404, odd);
    }

    as("ann");
    const photo = await makePhoto("red");
    const results = await Promise.all(
      Array.from({ length: 6 }, () => pictures.uploadPicture(upload(photo))),
    );
    assert.deepEqual(results, Array(6).fill({}));
    const [{ id }] = await query(
      "select id from profile_picture where user_id = 'ann'",
    );
    assert.equal(await count("profile_picture"), 2);
    assert.equal(await pictureOf("ann"), `upload:${id}`);
    assert.equal(await pictureOf("bob"), `upload:${bobs}`);
  });

  test("the profile form keeps or drops an upload, and can't take one", async () => {
    await query("insert into uploader values ('ann'), ('bob')");
    const anns = await uploadAs("ann");
    const bobs = await uploadAs("bob");
    const form = { handle: "bob", name: "bob" };
    // Someone else's.
    const stolen = { picture: `upload:${anns}`, "picture-before": "initial" };
    assert.deepEqual(await saveForm({ ...form, ...stolen }), { error: "" });
    assert.equal(await pictureOf("bob"), `upload:${bobs}`);
    // The form was open while the picture was replaced.
    const old = {
      picture: `upload:${bobs}`,
      "picture-before": `upload:${bobs}`,
    };
    const newer = await uploadAs("bob");
    await saveForm({ ...form, ...old, bio: "Hi" });
    assert.equal(await pictureOf("bob"), `upload:${newer}`);
    assert.equal(await count("profile where bio = 'Hi'"), 1);
    // Or from before there was one.
    const initial = { picture: "initial", "picture-before": "initial" };
    await saveForm({ ...form, ...initial });
    assert.equal(await pictureOf("bob"), `upload:${newer}`);
    // Another choice deletes it.
    const chosen = { picture: "login", "picture-before": `upload:${newer}` };
    await saveForm({ ...form, ...chosen });
    assert.equal(await pictureOf("bob"), "login");
    assert.equal((await getPicture(newer)).status, 404);
    // And nobody gets one back, or a first one, by asking for it.
    await saveForm({ ...form, ...old });
    assert.equal(await pictureOf("bob"), "login");
    await query("delete from profile where user_id = 'mod'");
    as("mod");
    await saveForm({ ...stolen, handle: "newbie", name: "New" });
    assert.equal(await pictureOf("mod"), "initial");
    assert.equal(await pictureOf("ann"), `upload:${anns}`);
  });

  test("staff remove pictures of whoever they can ban or mute", async () => {
    await addTeam();
    await addUser("owner2");
    await query("insert into moderator values ('owner2', true)");
    const people = ["bob", "mod2", "admin2", "owner2"];
    await query(
      "insert into uploader values ('bob'), ('mod2'), ('admin2'), ('admin')",
    );
    const ids: Record<string, string> = {};
    for (const id of [...people, "admin"]) ids[id] = await uploadAs(id);
    const remove = (id: string) => pictures.removeUploadedPicture(id, ids[id]);

    for (const id of [null, "ann", "bob"]) {
      as(id);
      const refusal = id ? /Only moderators/ : /signed out/;
      for (const person of people) {
        assert.match(errorOf(await remove(person)), refusal);
      }
    }
    as("mod");
    assert.match(errorOf(await remove("mod2")), /Only admins/);
    assert.match(errorOf(await remove("admin2")), /Only admins/);
    assert.match(errorOf(await remove("owner2")), /owner's picture/);
    as("admin");
    assert.match(errorOf(await remove("owner2")), /owner's picture/);
    assert.match(errorOf(await remove("admin")), /your own/);
    as("owner");
    assert.match(errorOf(await remove("owner2")), /owner's picture/);
    assert.deepEqual(await bans.mutePerson("admin", "day", "x"), {});
    as("admin");
    assert.match(errorOf(await remove("mod2")), /muted yourself/);
    assert.equal(await count("profile_picture"), 5);
    // Muted staff keep their tools for everyone else.
    assert.deepEqual(await remove("bob"), {});
    assert.equal(await pictureOf("bob"), "initial");
    assert.equal((await getPicture(ids.bob)).status, 404);
    as("owner");
    assert.deepEqual(await remove("mod2"), {});
    assert.deepEqual(await remove("admin2"), {});
    assert.equal(await count("profile_picture"), 2);

    // Not one that they haven't seen.
    const newer = await uploadAs("bob");
    as("mod");
    assert.match(errorOf(await remove("bob")), /any more/);
    assert.equal(await pictureOf("bob"), `upload:${newer}`);
    for (const odd of [undefined, null, 1, {}, "x"]) {
      const result = await pictures.removeUploadedPicture("bob", odd as string);
      assert.match(errorOf(result), /didn't work/);
    }
  });

  test("uploads and removals at the same moment never leave half of it", async () => {
    await query("insert into uploader values ('bob')");
    const photo = await makePhoto();
    for (let round = 0; round < 5; round++) {
      const old = await uploadAs("bob");
      const asMod = signedIn("mod");
      const uploading = pictures.uploadPicture(upload(photo));
      (globalThis as { testHeaders?: Headers }).testHeaders = asMod;
      const removing = pictures.removeUploadedPicture("bob", old);
      await Promise.all([uploading, removing]);
      const rows = await query("select id from profile_picture");
      assert.deepEqual(
        [await pictureOf("bob")],
        rows.map(({ id }) => `upload:${id}`),
      );
    }
  });

  test("an uploaded picture goes with the profile or account", async () => {
    await query("insert into uploader values ('ann'), ('bob')");
    await uploadAs("ann");
    const id = await uploadAs("bob");
    await profileActions.removeProfile().catch(() => {});
    assert.equal(await count("profile_picture"), 1);
    assert.equal((await getPicture(id)).status, 404);
    // Nor can they upload one without a profile.
    const result = await pictures.uploadPicture(upload(await makePhoto()));
    assert.match(errorOf(result), /profile first/);
    as("ann");
    await accounts.deleteAccount();
    for (const table of [
      "profile_picture",
      "upload_log where user_id = 'ann'",
    ]) {
      assert.equal(await count(table), 0, table);
    }
    assert.equal(await count("uploader"), 1);
  });

  test("uploads stop before the database is full", async () => {
    await query("insert into uploader values ('ann'), ('bob')");
    await uploadAs("bob");
    await uploadAs("ann");
    await query(
      "update profile_picture set size = 50 * 1024 * 1024 where user_id = 'bob'",
    );
    mock.method(console, "error", () => {});
    as("ann");
    const before = await pictureOf("ann");
    const result = await pictures.uploadPicture(upload(await makePhoto()));
    assert.match(errorOf(result), /no room/);
    assert.equal(await pictureOf("ann"), before);
    // Replacing the big one makes room.
    await uploadAs("bob");
    await uploadAs("ann");
  });

  const makeCard = () =>
    sharp({
      create: { width: 450, height: 700, channels: 3, background: "#6fcbf6" },
    })
      .webp()
      .toBuffer();
  /** Stands in for AniList, which only has character 40. */
  function mockCharacters() {
    wait();
    const character = {
      name: { full: "Rei", native: null, alternative: [] },
      image: { large: "https://s4.anilist.co/rei.png" },
      media: { edges: [] },
    };
    mock.method(globalThis, "fetch", async (_: string, init: RequestInit) => {
      const { variables } = JSON.parse(String(init.body));
      return variables.id === 40
        ? Response.json({ data: { Character: character } })
        : Response.json(
            { data: null, errors: [{ status: 404, message: "Not Found." }] },
            { status: 404 },
          );
    });
  }
  const galleryIds = async () =>
    (await galleryData.getGallery(40)).map(({ id }) => id);
  /** Adds a picture to character 40 and returns its id. */
  async function addToGallery(userId: string) {
    const refusal = await galleryData.saveGalleryPicture(
      userId,
      40,
      await makeCard(),
    );
    assert.equal(refusal, null);
    return (await galleryIds()).at(-1)!;
  }
  async function giveCards(userId: string, characterId = 40) {
    await query(
      "insert into loot_box values ($1, '2026-12-01') on conflict do nothing",
      [userId],
    );
    await query(
      `insert into loot_character (user_id, day, slot, character_id, rarity)
       select $1, '2026-12-01', count(*), $2, 'backstage'
       from loot_character where user_id = $1`,
      [userId, characterId],
    );
  }
  const getGalleryImage = (id: string) =>
    galleryRoute.GET(new Request("http://x/"), {
      params: Promise.resolve({ id }),
    });

  test("only staff and approved people add to galleries", async () => {
    await addTeam();
    mockCharacters();
    const card = upload(await makeCard());
    as(null);
    assert.match(
      errorOf(await gallery.addGalleryPicture(40, card)),
      /signed out/,
    );
    as("ann");
    assert.match(errorOf(await gallery.addGalleryPicture(40, card)), /can't/);
    assert.equal(await count("character_picture"), 0);
    await query("insert into uploader values ('ann')");
    for (const id of ["ann", "mod", "admin", "owner"]) {
      as(id);
      assert.deepEqual(await gallery.addGalleryPicture(40, card), {}, id);
    }
    // That doesn't let moderators upload one for their profile.
    as("mod");
    const own = await pictures.uploadPicture(upload(await makePhoto()));
    assert.match(errorOf(own), /You can't/);
    const added = await galleryData.getGallery(40);
    assert.deepEqual(
      added.map(({ addedBy }) => addedBy),
      ["ann", "mod", "admin", "owner"],
    );
    const answer = await getGalleryImage(added[0].id);
    assert.equal(answer.headers.get("content-type"), "image/webp");
    assert.equal(answer.headers.get("x-content-type-options"), "nosniff");
    assert.match(answer.headers.get("content-security-policy")!, /sandbox/);
    for (const odd of ["", "x", `${added[0].id}'`, "A".repeat(22)]) {
      assert.equal((await getGalleryImage(odd)).status, 404, odd);
    }
  });

  test("galleries only take pictures the form makes, of real characters", async () => {
    mockCharacters();
    mock.method(console, "error", () => {});
    as("mod");
    const card = upload(await makeCard());
    for (const odd of [undefined, null, "40", 0, -1, 1.5, {}, NaN]) {
      const result = await gallery.addGalleryPicture(odd as number, card);
      assert.match(errorOf(result), /didn't work/);
    }
    for (const odd of [new FormData(), undefined, null, "x"]) {
      const result = await gallery.addGalleryPicture(40, odd as FormData);
      assert.match(errorOf(result), /didn't work/);
    }
    assert.ok(errorOf(await gallery.addGalleryPicture(41, card)));
    for (const odd of [GIF, Buffer.from("<script>"), await makePhoto()]) {
      const result = await gallery.addGalleryPicture(40, upload(odd));
      assert.match(errorOf(result), /isn't a picture/);
    }
    const huge = upload(Buffer.alloc(3 * 1024 * 1024));
    assert.match(errorOf(await gallery.addGalleryPicture(40, huge)), /too big/);
    assert.equal(await count("character_picture"), 0);
  });

  test("a gallery and a day have limits, also when many come at once", async () => {
    const card = await makeCard();
    const results = await Promise.all(
      Array.from({ length: 14 }, () =>
        galleryData.saveGalleryPicture("mod", 40, card),
      ),
    );
    assert.equal(results.filter((refusal) => refusal === null).length, 10);
    assert.match(results.find(Boolean)!, /10 pictures/);
    mock.method(console, "error", () => {});
    await query("update character_picture set size = 15 * 1024 * 1024");
    assert.match(
      (await galleryData.saveGalleryPicture("mod", 41, card)) ?? "",
      /no room/,
    );
    await query(
      "insert into upload_log (user_id, is_gallery) select 'mod', true from generate_series(1, 99)",
    );
    const starts = await Promise.all(
      Array.from({ length: 5 }, () => pictureData.startUpload("mod", true)),
    );
    assert.equal(starts.filter((refusal) => refusal === null).length, 1);
    // It doesn't use up the pictures for their profile.
    await query("insert into uploader values ('mod')");
    assert.equal(await pictureData.startUpload("mod"), null);
  });

  test("bans stop people from using galleries, also during an upload", async () => {
    mockCharacters();
    const id = await addToGallery("mod");
    await giveCards("ann");
    await query("insert into uploader values ('ann')");
    const form = upload(await makeCard());
    const file = form.get("file") as File;
    const read = file.arrayBuffer.bind(file);
    file.arrayBuffer = async () => {
      await query(
        "insert into ban (user_id, reason, logins) values ('ann', 'Rude pictures', '{}')",
      );
      return read();
    };
    as("ann");
    const added = await gallery.addGalleryPicture(40, form);
    assert.match(errorOf(added), /Rude pictures/);
    assert.match(
      errorOf(await gallery.chooseCharacterPicture(40, id)),
      /Rude pictures/,
    );
    assert.equal(await count("character_picture"), 1);
    // Whoever was stopped during it can't save either.
    assert.match(
      (await galleryData.saveGalleryPicture("bob", 40, await makeCard())) ?? "",
      /can't/,
    );
  });

  test("whoever owns the card can use its pictures", async () => {
    const id = await addToGallery("mod");
    as(null);
    const choose = (character: number, picture: string | null) =>
      gallery.chooseCharacterPicture(character, picture);
    assert.match(errorOf(await choose(40, id)), /signed out/);
    as("ann");
    assert.match(errorOf(await choose(40, id)), /your collection/);
    assert.match(errorOf(await choose(40, null)), /your collection/);
    await giveCards("ann");
    await giveCards("ann", 41);
    // One of another character.
    assert.match(errorOf(await choose(41, id)), /gone/);
    for (const odd of [undefined, "", "x", 1, {}]) {
      assert.match(errorOf(await choose(40, odd as string)), /didn't work/);
    }
    assert.equal(await pictureOf("ann"), "initial");

    await query("insert into uploader values ('ann')");
    await uploadAs("ann");
    assert.deepEqual(await choose(40, id), {});
    assert.equal(await pictureOf("ann"), `character:40:${id}`);
    assert.equal(await count("profile_picture"), 0);
    const { pictureUrl } = await import("./profile-data");
    const picture = { from: "character", id: 40, galleryId: id } as const;
    assert.equal(
      await pictureUrl(picture, null),
      `/api/images/character/${id}`,
    );

    // The form keeps it, and can't be used to get one.
    const form = { handle: "ann", name: "ann" };
    const value = `character:40:${id}`;
    await saveForm({ ...form, picture: value, "picture-before": value });
    assert.equal(await pictureOf("ann"), value);
    as("bob");
    await giveCards("bob");
    const bobs = { handle: "bob", name: "bob", picture: value };
    await saveForm({ ...bobs, "picture-before": "initial" });
    assert.equal(await pictureOf("bob"), "initial");

    as("ann");
    assert.deepEqual(await choose(40, null), {});
    assert.equal(await pictureOf("ann"), "character:40");
    await profileActions.removeProfile().catch(() => {});
    assert.match(errorOf(await choose(40, id)), /profile first/);
  });

  test("a card can't be traded while one of its pictures is used", async () => {
    const id = await addToGallery("mod");
    await giveCards("ann", 40);
    await giveCards("ann", 4);
    const characters = () => lootData.countTradeable("ann");
    assert.equal(await characters(), 2);
    as("ann");
    assert.deepEqual(await gallery.chooseCharacterPicture(40, id), {});
    // Not the last one of 40, but 4 is someone else.
    assert.equal(await characters(), 1);
    await giveCards("ann", 40);
    assert.equal(await characters(), 2);
  });

  test("staff and whoever added it remove a picture, and profiles go back", async () => {
    await query("insert into uploader values ('ann')");
    const anns = await addToGallery("ann");
    const mods = await addToGallery("mod");
    await giveCards("bob");
    as("bob");
    assert.deepEqual(await gallery.chooseCharacterPicture(40, anns), {});
    for (const id of [null, "bob"]) {
      as(id);
      assert.ok(errorOf(await gallery.deleteGalleryPicture(anns)));
    }
    as("ann");
    assert.match(errorOf(await gallery.deleteGalleryPicture(mods)), /gone/);
    for (const odd of [undefined, null, 1, {}, "x"]) {
      const result = await gallery.deleteGalleryPicture(odd as string);
      assert.match(errorOf(result), /didn't work/);
    }
    assert.equal(await count("character_picture"), 2);
    assert.deepEqual(await gallery.deleteGalleryPicture(anns), {});
    assert.equal(await pictureOf("bob"), "character:40");
    assert.equal((await getGalleryImage(anns)).status, 404);
    as("mod2");
    assert.deepEqual(await gallery.deleteGalleryPicture(mods), {});
    assert.equal(await count("character_picture"), 0);
  });

  test("choosing a picture while it's removed never leaves a broken one", async () => {
    await giveCards("bob");
    for (let round = 0; round < 8; round++) {
      const id = await addToGallery("mod");
      await Promise.all([
        galleryData.savePictureChoice("bob", 40, id),
        galleryData.removeGalleryPicture("mod", id),
      ]);
      assert.doesNotMatch(await pictureOf("bob"), /:40:/);
    }
  });

  test("removing or choosing a picture never blocks deleting its account", async () => {
    for (let round = 0; round < 15; round++) {
      const name = `leaver${round}`;
      await addUser(name);
      await query("insert into uploader values ($1)", [name]);
      const id = await addToGallery(name);
      await giveCards(name);
      assert.equal(await galleryData.savePictureChoice(name, 40, id), null);
      // Whichever comes first, none of them fails.
      await Promise.all([
        query('delete from "user" where id = $1', [name]),
        round % 2
          ? galleryData.removeGalleryPicture("mod", id)
          : galleryData.savePictureChoice(name, 40, id),
      ]);
      await query("delete from character_picture");
    }
    assert.equal(await count("profile where handle like 'leaver%'"), 0);
  });

  test("pictures in a gallery stay when an account goes", async () => {
    await query("insert into uploader values ('ann')");
    await addToGallery("ann");
    as("ann");
    await accounts.deleteAccount();
    const [picture] = await galleryData.getGallery(40);
    assert.equal(picture.addedBy, null);
  });

  async function befriend(one = "ann", other = "bob") {
    await friendData.requestFriend(one, other);
    await friendData.acceptFriend(other, one);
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

  test("a moderator isn't banned through an account they once had", async () => {
    await query(
      "update account set provider_id = 'google' where user_id = 'mod2'",
    );
    const { rememberLogin } = await import("./ban-data");
    // The login that is mod2's now was bob's before.
    await rememberLogin("bob", "google", "mod2");
    as("mod");
    assert.match(errorOf(await bans.banPerson("bob", "day", "x")), /moderator/);
    assert.equal(await count("ban"), 0);
    await query("delete from past_login");
    assert.deepEqual(await bans.banPerson("bob", "day", "x"), {});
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
            completedAt: { year: 2024, month: id === 1 ? null : 5, day: 17 },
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

  test("gift boxes only open for whoever got them", async () => {
    const asked = standInForAniList();
    const [{ id }] = await query(
      "insert into gift (user_id, amount) values ('ann', 2) returning id",
    );
    for (const who of [null, "bob", "mod"]) {
      as(who);
      assert.ok("error" in (await loot.openGift(id, 1)), `${who}`);
    }
    as("ann");
    for (const [gift, box] of [
      [id, 2],
      [id, 0],
      [id, 11],
      [String(id), 1],
      [2 ** 31, 1],
      [{}, null],
    ]) {
      assert.ok("error" in (await loot.openGift(gift, box)), `${gift} ${box}`);
    }
    assert.equal(asked(), 0);
    assert.ok("cards" in (await loot.openGift(id, 1)));
    // It's not the daily box, which opens on top of it.
    const daily = await loot.openDailyBox();
    assert.equal("cards" in daily && daily.cards.length, 10);
    assert.equal(await count("loot_character"), 20);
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
    wait();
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
        dated: 0,
        missing: ["Show 3"],
      },
    );
    assert.deepEqual(await listOf(), [
      "ann 1 watching 5 4",
      "ann 2 completed 9 12",
      "ann 7 paused 1 1",
      "bob 1 watching 5 4",
    ]);
    assert.deepEqual(
      await query(
        "select anime_id, finished_on::text from list_entry where finished_on is not null",
      ),
      [{ anime_id: 2, finished_on: "2024-05-17" }],
    );
    await imports.importFromAniList("anime", "someone", true);
    assert.deepEqual(await listOf(), [
      "ann 1 completed 9 12",
      "ann 2 completed 9 12",
      "ann 7 paused 1 1",
      "bob 1 watching 5 4",
    ]);
  });

  test("looking up a list and importing it reads it once", async () => {
    wait();
    const calls = standInForAniList();
    as("ann");
    const found = await imports.findAniListUser("anime", "Twice");
    assert.ok("counts" in found);
    const saved = await imports.importFromAniList("anime", "twice", false);
    assert.ok("added" in saved && saved.added === 2);
    assert.equal(calls(), 1);
    // Not for another list.
    await imports.findAniListUser("manga", "twice");
    await imports.findAniListUser("anime", "other");
    assert.equal(calls(), 3);
    // And not for long.
    wait(5);
    await imports.findAniListUser("anime", "twice");
    assert.equal(calls(), 4);
  });

  test("searches and imports leave some of the limit for pages", async () => {
    as("ann");
    let calls = 0;
    let left = "30";
    mock.method(globalThis, "fetch", async () => {
      calls++;
      return Response.json(
        { data: null },
        { headers: { "x-ratelimit-remaining": left } },
      );
    });
    const search = (q: string) =>
      anilist.searchEverything(q, 5).then(
        () => "answered",
        (error) => (error.status === 429 ? "waits" : "asked"),
      );
    wait();
    // They count as 5 each.
    const results = await Promise.all(
      Array.from({ length: 10 }, (_, i) => search(`many ${i}`)),
    );
    assert.equal(results.filter((it) => it === "asked").length, 4);
    assert.equal(results.filter((it) => it === "waits").length, 6);
    assert.equal(calls, 4);
    const mal = {
      malId: 1,
      title: "A",
      status: "watching",
      score: null,
      progress: 1,
      updatedAt: 0,
    };
    assert.ok(
      "retryIn" in (await imports.importMalBatch("anime", [mal], false)),
    );
    await assert.rejects(anilist.getUpNextMedia([1]), { status: 429 });
    await assert.rejects(anilist.getStatsMedia("anime", [1]), { status: 429 });
    // Pages still ask.
    await anilist.getTheme("anime", "Elf", 60, 1).catch(() => {});
    assert.equal(calls, 5);
    // What AniList says counts too.
    wait();
    left = "12";
    assert.equal(await search("one"), "asked");
    assert.equal(await search("two"), "waits");
  });

  test("a search by theme leaves out what it would spoil", async () => {
    const asked: Record<string, unknown>[] = [];
    const show = (id: number, isMediaSpoiler: boolean) => ({
      id,
      tags: [{ name: "Elf", isMediaSpoiler }],
    });
    mock.method(globalThis, "fetch", async (_: string, init: RequestInit) => {
      asked.push(JSON.parse(String(init.body)).variables);
      const media = [show(1, false), show(2, true)];
      const pageInfo = { hasNextPage: false };
      return Response.json({ data: { Page: { pageInfo, media } } });
    });
    wait();
    const filters = { theme: "elf", sort: "popular", page: 1 } as const;
    const elf = { tag: "Elf", fit: 60 };
    const { results } = await anilist.searchMedia("anime", filters, elf);
    assert.deepEqual(results, [{ id: 1 }]);
    assert.deepEqual([asked[0].tag, asked[0].fit], [["Elf"], 60]);
    // Without one, AniList would read even a null as a filter.
    await anilist.searchMedia("anime", { sort: "popular", page: 1 });
    assert.ok(!("tag" in asked[1]) && !("fit" in asked[1]));
    // The same on a theme's own page.
    const page = await anilist.getTheme("anime", "Elf", 60, 1);
    assert.deepEqual(page.results, [{ id: 1 }]);
    assert.deepEqual(asked[2].tag, ["Elf"]);
  });

  test("a theme's search finds parts of words, and goes on where that ends", async () => {
    const show = (id: number, english: string, isMediaSpoiler = false) => ({
      ...{ id, synonyms: null, tags: [{ name: "Robot", isMediaSpoiler }] },
      title: { romaji: null, english, native: null },
    });
    const many = Array.from({ length: 38 }, (_, i) =>
      show(i + 1, `Cyberia ${i}`),
    );
    const other = {
      ...show(39, "Other"),
      title: { romaji: null, english: "Other", native: "サイバー" },
    };
    const alias = { ...show(40, "Alias"), synonyms: ["Cyberalias"] };
    // What AniList finds itself, more than fits in one request.
    let theirs = Array.from({ length: 60 }, (_, i) =>
      show(101 + i, `The Cyber ${i}`),
    );
    let isListDown = false;
    let isSearchDown = false;
    let isRestDown = false;
    let asked: Record<string, unknown>[] = [];
    mock.method(console, "error", () => {});
    mock.method(console, "warn", () => {});
    mock.method(globalThis, "fetch", async (_: string, init: RequestInit) => {
      const { query: text, variables } = JSON.parse(String(init.body));
      assert.match(text, /isAdult: false/);
      if (/page4: Page/.test(text)) {
        if (isListDown) return new Response("", { status: 500 });
        const page1 = { media: [show(98, "Cyberpunk", true), ...many] };
        const page2 = { media: [other, alias] };
        const none = { media: [] };
        const data = { page1, page2, page3: none, page4: none };
        return Response.json({ data });
      }
      assert.match(text, /id_not_in: \$without/);
      asked.push(variables);
      const { page, perPage, without } = variables;
      if (isSearchDown || (isRestDown && without)) {
        return new Response("", { status: 500 });
      }
      const all = theirs.filter(({ id }) => !without?.includes(id));
      const media = all.slice((page - 1) * perPage, page * perPage);
      const pageInfo = { hasNextPage: page * perPage < all.length };
      return Response.json({ data: { Page: { pageInfo, media } } });
    });
    const search = async (page: number, q = "Cyber") => {
      wait();
      asked = [];
      const it = await anilist.searchTheme("anime", "Robot", 75, page, q);
      return { ids: it.results.map(({ id }) => id), next: it.hasNextPage };
    };
    const ids = (from: number, to: number) =>
      Array.from({ length: to - from + 1 }, (_, i) => from + i);
    // Ours, AniList's most popular 50, and the rest.
    const firstPage = { ids: ids(1, 36), next: true };
    assert.deepEqual(await search(1), firstPage);
    assert.equal(asked.length, 1);
    assert.deepEqual([asked[0].tag, asked[0].fit], [["Robot"], 75]);
    assert.deepEqual(await search(2), {
      ids: [37, 38, 40, ...ids(101, 133)],
      next: true,
    });
    assert.deepEqual(await search(3), { ids: ids(134, 160), next: false });
    assert.equal((asked[1].without as number[]).length, 39 + 50);
    assert.deepEqual([asked[1].tag, asked[1].perPage], [["Robot"], 36]);
    // The rest can fail by itself.
    isRestDown = true;
    assert.deepEqual(await search(3), { ids: ids(134, 150), next: false });
    await assert.rejects(search(4));
    isRestDown = false;

    // With fewer, one request has everything.
    theirs = theirs.slice(0, 40);
    assert.deepEqual(await search(3), { ids: ids(134, 140), next: false });
    assert.equal(asked.length, 1);
    wait();
    // Only what a card shows is passed on.
    const native = await anilist.searchTheme("anime", "Robot", 75, 1, "サイ");
    assert.deepEqual(native.results[0], {
      id: 39,
      title: { romaji: null, english: "Other" },
    });

    // Either of the two is better than nothing.
    isSearchDown = true;
    assert.deepEqual(await search(1), firstPage);
    assert.deepEqual(await search(2), { ids: [37, 38, 40], next: false });
    await assert.rejects(search(1, "zz"));
    isSearchDown = false;
    isListDown = true;
    assert.deepEqual(await search(1), { ids: ids(101, 136), next: true });
  });

  test("searches find parts of words in popular titles", async () => {
    const show = (id: number, english: string, more = {}) => ({
      ...{ id, format: "TV", genres: ["Action"], seasonYear: 2020 },
      ...{ status: "FINISHED", season: "FALL", startDate: { year: 2019 } },
      title: { romaji: null, english, native: null },
      synonyms: ["Same"],
      tags: [{ name: "Robot", isMediaSpoiler: false }],
      ...more,
    });
    const popular = [
      show(1, "Cyberpunk", { seasonYear: 2022, genres: ["Drama"] }),
      show(2, "Supercyber"),
      show(3, "Cyber City", { format: "OVA", status: "RELEASING" }),
      show(4, "Other", { season: "WINTER" }),
    ];
    let found = [show(3, "Cyber City"), show(50, "The Cyber")];
    const pageInfo = { hasNextPage: false };
    let isSearchDown = false;
    let asked: Record<string, unknown>[] = [];
    const robot = { tag: "Robot", fit: 60 };
    let lists: string[] = [];
    mock.method(console, "error", () => {});
    mock.method(console, "warn", () => {});
    mock.method(globalThis, "fetch", async (_: string, init: RequestInit) => {
      const { query: text, variables } = JSON.parse(String(init.body));
      const none = { pageInfo, media: [] };
      if (/characters: Page/.test(text)) {
        const people = { characters: [], staff: [], studios: [], pageInfo };
        const data = { characters: people, voices: people, companies: people };
        const anime = { pageInfo, media: [found[1], show(51, "Cyber")] };
        return Response.json({ data: { ...data, anime, manga: none } });
      }
      const chunk = /\b(page\d+): Page/.exec(text)?.[1];
      if (chunk) {
        lists.push(chunk);
        // The second list only repeats a title.
        const pages = [...text.matchAll(/\b(page\d+): Page/g)].map(
          ([, name]) => [name, none],
        );
        const media = chunk === "page1" ? popular : [popular[0]];
        const data = { ...Object.fromEntries(pages), [chunk]: { media } };
        return Response.json({ data });
      }
      asked.push(variables);
      if (isSearchDown) return new Response("", { status: 500 });
      const { only, without = [] } = variables;
      const media = (
        only
          ? [...popular, ...found].filter(({ id }) => only.includes(id))
          : found
      ).filter(({ id }) => !without.includes(id));
      return Response.json({ data: { Page: { pageInfo, media } } });
    });
    const search = async (
      filters = {},
      theme: { tag: string; fit: number } | null = null,
    ) => {
      wait();
      asked = [];
      const { results } = await anilist.searchMedia(
        "anime",
        { q: "CYBER", sort: "popular", page: 1, ...filters },
        theme,
      );
      return results.map(({ id }) => id);
    };
    // Starts of words, what AniList adds, and then other parts of words.
    assert.deepEqual(await search(), [1, 3, 50, 2]);
    assert.deepEqual([asked.length, asked[0].search], [1, "cyber"]);
    // The third would leave too little for other searches.
    assert.deepEqual(lists, ["page1", "page5"]);
    assert.deepEqual(await search({ page: 2 }), []);

    // Ours fit the filters too. AniList filters its own.
    const usual = found;
    found = [];
    assert.deepEqual(await search({ genre: "Drama" }), [1]);
    assert.deepEqual(await search({ year: 2020 }), [3, 2]);
    assert.deepEqual(await search({ format: "OVA" }), [3]);
    assert.deepEqual(await search({ status: "RELEASING" }), [3]);
    assert.deepEqual(await search({ season: "WINTER" }), []);
    // Manga have no season year.
    wait();
    const old = { q: "cyber", year: 2019, sort: "popular", page: 1 } as const;
    const manga2019 = await anilist.searchMedia("manga", old);
    assert.equal(manga2019.results.length, 3);

    // Someone who types "lain" doesn't mean every villain.
    popular.push(show(5, "Villain"));
    found = [show(61, "Lain's Day"), show(60, "Serial Lain")];
    assert.deepEqual(await search({ q: "lain" }), [61, 60, 5]);
    assert.deepEqual(await search({ q: "lain" }, robot), [61, 60, 5]);
    wait();
    const lain = await anilist.searchEverything("lain", 6);
    assert.deepEqual(
      lain.anime.items.map(({ id }) => id),
      [60, 51, 5],
    );
    found = usual;

    // In another order, AniList sorts all of them together.
    const orders = () =>
      asked.map(({ sort, page, only, search }) => [sort, page, only, search]);
    await search({ sort: "score", genre: "Drama", page: 2 });
    assert.deepEqual(orders(), [
      [["POPULARITY_DESC", "ID"], 1, undefined, "cyber"],
      [["SCORE_DESC", "ID"], 2, [1, 3, 50], undefined],
    ]);
    // Unless there are too many: the best could be any of them.
    pageInfo.hasNextPage = true;
    await search({ sort: "score", page: 2 });
    assert.deepEqual(orders()[1], [
      ["SCORE_DESC", "ID"],
      2,
      undefined,
      "cyber",
    ]);
    assert.ok(!("without" in asked[1]));
    pageInfo.hasNextPage = false;

    // With a theme, only its titles, and none that it would spoil.
    popular[0].tags[0].isMediaSpoiler = true;
    found[1].tags[0].isMediaSpoiler = true;
    assert.deepEqual(await search({}, robot), [3, 2]);
    assert.deepEqual(asked[0].tag, ["Robot"]);
    await search({ sort: "score" }, robot);
    assert.deepEqual([asked[0].tag, asked[1].only], [["Robot"], [2, 3]]);
    pageInfo.hasNextPage = true;
    assert.deepEqual(await search({ sort: "score" }, robot), [3]);
    assert.deepEqual(asked[1].tag, ["Robot"]);
    pageInfo.hasNextPage = false;
    popular[0].tags[0].isMediaSpoiler = false;
    found[1].tags[0].isMediaSpoiler = false;
    // Its list still loads when the popular ones have to wait.
    wait();
    await anilist.warmUpSearch(); // Leaves 22.
    lists = [];
    await anilist.searchTheme("anime", "Robot", 60, 1, "cyber");
    assert.equal(lists.length, 1);

    // The timer job loads what there's room for.
    wait();
    lists = [];
    await anilist.warmUpSearch();
    assert.deepEqual(lists, ["page1", "page5"]);

    // A title that both find shows once.
    wait();
    const [, theirs] = found;
    found[1] = show(1, "Cyberpunk");
    const both = await anilist.searchEverything("cyber", 6);
    const shown = both.anime.items.map(({ id }) => id);
    assert.deepEqual([shown, both.anime.hasMore], [[51, 1, 3, 2], false]);
    found[1] = theirs;

    // Without a title, there's nothing for us to look through.
    lists = [];
    await search({ q: undefined });
    assert.deepEqual([lists.length, asked.length], [0, 1]);

    // Everything at once: a title's whole name goes first, known or not.
    wait();
    const { anime, manga } = await anilist.searchEverything("Cyber", 4);
    assert.deepEqual(
      [anime.items.map(({ id }) => id), anime.hasMore],
      [[51, 1, 3, 50], true],
    );
    // Those lists would leave too little for other searches.
    assert.equal(manga.items.length, 0);

    isSearchDown = true;
    assert.deepEqual(await search(), [1, 3, 2]);
    await assert.rejects(search({ q: "zz" }));
  });

  test("too many friend requests get an explanation", async () => {
    await query(
      "insert into request_log (user_id) select 'ann' from generate_series(1, 20)",
    );
    as("ann");
    assert.match((await friends.changeFriend("request", "bob")).error!, /20/);
    assert.equal(await count("friendship"), 0);
  });

  test("the timetable job also cleans up", async () => {
    standInForAniList();
    mock.method(console, "error", () => {});
    await query(
      "update session set expires_at = now() - interval '1 minute' where user_id = 'ann'",
    );
    await query(
      "insert into upload_log values ('ann', now() - interval '2 days'), ('ann', now())",
    );
    const before = await count("session");
    const warn = mock.method(console, "warn", () => {});
    wait();
    await timetable.POST();
    assert.equal(await count("session"), before - 1);
    assert.equal(await count("upload_log"), 1);
    // It loads the titles for searches too, which this AniList doesn't have.
    assert.match(String(warn.mock.calls[0]?.arguments[0]), /some titles/);
  });

  test("nobody asks AniList again until it's ready", async () => {
    wait();
    as("ann");
    let calls = 0;
    mock.method(globalThis, "fetch", async () => {
      calls++;
      return new Response("Too many", {
        status: 429,
        headers: { "retry-after": "1" },
      });
    });
    const batch = [
      {
        malId: 1,
        title: "A",
        status: "watching",
        score: null,
        progress: 1,
        updatedAt: 0,
      },
    ];
    const send = () => imports.importMalBatch("anime", batch, false);
    assert.deepEqual(await send(), { retryIn: 1 });
    assert.deepEqual(await send(), { retryIn: 1 });
    assert.match(
      errorOf(await imports.findAniListUser("anime", "busy")),
      /busy/,
    );
    assert.equal(calls, 1);
    wait();
    standInForAniList();
    assert.ok("counts" in (await imports.findAniListUser("anime", "busy")));
  });

  test("what isn't out yet can only be planned", async () => {
    wait();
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

  test("up next is what the visitor themselves is watching", async () => {
    wait();
    const { loadUpNext } = await import("./up-next-data");
    let asked: number[] = [];
    const answer = async (_: string, init: RequestInit) => {
      asked = JSON.parse(String(init.body)).variables.ids;
      const media = asked.map((id) => ({
        ...{ id, type: "ANIME", status: "FINISHED", episodes: 12 },
        title: { romaji: `Show ${id}`, english: null },
        coverImage: { extraLarge: null, color: null },
        nextAiringEpisode: null,
      }));
      const aired = {
        airingSchedules: [
          { mediaId: 1, episode: 2, airingAt: 10 },
          { mediaId: 1, episode: 12, airingAt: 10 },
        ],
      };
      return Response.json({ data: { Page: { media }, aired } });
    };
    mock.method(globalThis, "fetch", answer);
    await query(`insert into list_entry
      (user_id, anime_id, kind, status, progress, updated_at) values
      ('ann', 1, 'anime', 'watching', 2, now() - interval '1 day'),
      ('ann', 2, 'anime', 'watching', 0, now()),
      ('ann', 3, 'anime', 'planning', 0, now()),
      ('ann', 4, 'anime', 'completed', 12, now()),
      ('ann', 5, 'manga', 'watching', 1, now()),
      ('bob', 6, 'anime', 'watching', 1, now())`);
    const shown = async () =>
      (await loadUpNext(new Date())).map(({ id, episode }) => [id, episode]);
    as("ann");
    assert.deepEqual(await shown(), [
      [2, 1],
      [1, 3],
    ]);
    assert.deepEqual(asked, [1, 2]);
    // The latest of what came out at once.
    const [first] = (await anilist.getUpNextMedia([1])).values();
    assert.equal(first.lastAired?.episode, 12);
    // Finishing one asks AniList for the same, which is kept.
    await query(
      "update list_entry set status = 'completed', updated_at = now(), finished_on = current_date where anime_id = 2",
    );
    assert.deepEqual(await shown(), [[1, 3]]);
    assert.deepEqual(asked, [1, 2]);
    as("bob");
    assert.deepEqual(await shown(), [[6, 2]]);
    asked = [];
    as("mod");
    assert.deepEqual(await shown(), []);
    as(null);
    assert.deepEqual(await shown(), []);
    assert.deepEqual(asked, []);

    // The home page goes on without it when AniList fails or is slow.
    as("ann");
    mock.method(console, "error", () => {});
    mock.method(console, "warn", () => {});
    mock.method(globalThis, "fetch", async () => {
      throw new Error("down");
    });
    assert.deepEqual(await shown(), []);
    mock.method(globalThis, "fetch", async () => {
      await setTimeout(1_900);
      throw new Error("slow");
    });
    const start = performance.now();
    assert.deepEqual(await shown(), []);
    assert.ok(performance.now() - start < 1_500);
  });

  test("stats are about the visitor's own list", async () => {
    wait();
    const { loadStats } = await import("./stats-data");
    const { getStarted } = await import("./list-data");
    let asked: { ids: number[]; type: string }[] = [];
    let failing = 0;
    let released = true;
    const answer = async (_: string, init: RequestInit) => {
      const { ids, type } = JSON.parse(String(init.body)).variables;
      asked.push({ ids, type });
      if (ids.includes(failing)) throw new Error("down");
      const media = ids.map((id: number) => ({
        id,
        title: { romaji: `Show ${id}`, english: null },
        coverImage: { extraLarge: null, color: null },
        ...{ duration: 24, averageScore: 70 },
        status: released ? "FINISHED" : "NOT_YET_RELEASED",
        ...{ seasonYear: 2020, startDate: { year: 2020 } },
        ...{ genres: ["Drama"], studios: { nodes: [] } },
      }));
      return Response.json({ data: { Page: { media } } });
    };
    mock.method(globalThis, "fetch", answer);
    await query(`insert into list_entry
      (user_id, anime_id, kind, status, progress, score) values
      ('ann', 1, 'anime', 'watching', 2, null),
      ('ann', 2, 'anime', 'completed', 0, null),
      ('ann', 3, 'anime', 'planning', 0, null),
      ('ann', 4, 'anime', 'planning', 0, 8),
      ('ann', 5, 'manga', 'dropped', 7, 3),
      ('bob', 6, 'anime', 'completed', 12, 9)`);
    const ids = async (id: string, kind: "anime" | "manga") =>
      (await getStarted(id, kind)).map(({ mediaId }) => mediaId);
    assert.deepEqual(await ids("ann", "anime"), [1, 2, 4]);
    assert.deepEqual(await ids("ann", "manga"), [5]);
    const { isEmpty, stats } = await loadStats("ann", "anime");
    assert.equal(isEmpty, false);
    assert.equal(stats?.minutes, 48);
    assert.equal(stats?.average, 8);
    assert.equal((await loadStats("ann", "manga")).stats?.progress, 7);
    assert.deepEqual(asked, [
      { ids: [1, 2, 4], type: "ANIME" },
      { ids: [5], type: "MANGA" },
    ]);
    // Without scores, or with nothing but those, there's still something to show.
    await query("update list_entry set score = null where user_id = 'ann'");
    assert.equal((await loadStats("ann", "anime")).isEmpty, false);
    await query(
      "update list_entry set status = 'planning', progress = 0, score = 8 where user_id = 'ann'",
    );
    assert.equal((await loadStats("ann", "anime")).isEmpty, false);
    // Something that isn't out yet doesn't count.
    released = false;
    assert.equal((await loadStats("ann", "manga")).isEmpty, true);
    released = true;
    // Nothing to ask about.
    asked = [];
    assert.equal((await loadStats("mod", "anime")).isEmpty, true);
    assert.equal((await loadStats("bob", "manga")).isEmpty, true);
    assert.deepEqual(asked, []);

    // A long list goes in parts, and shows once it has all of them.
    await query(`insert into list_entry
      (user_id, anime_id, kind, status, progress)
      select 'bob', n, 'anime', 'completed', 1 from generate_series(101, 219) n`);
    mock.method(console, "error", () => {});
    failing = 219;
    const failed = await loadStats("bob", "anime");
    assert.deepEqual([failed.isEmpty, failed.stats], [false, null]);
    failing = 0;
    asked = [];
    assert.equal((await loadStats("bob", "anime")).stats?.started, 120);
    assert.ok(asked.length > 2 && asked.every(({ ids }) => ids.length <= 50));
  });

  test("a ticket only counts the episode it shows", async () => {
    wait();
    mock.method(globalThis, "fetch", async (_: string, init: RequestInit) => {
      const { id } = JSON.parse(String(init.body)).variables;
      const Media = { id, status: "FINISHED", episodes: 12, chapters: null };
      return Response.json({ data: { Media } });
    });
    await query(
      "insert into list_entry (user_id, anime_id, status, progress) values ('ann', 1, 'watching', 2)",
    );
    as("ann");
    const tear = async (from?: unknown) => {
      const result = await lists.finishNext("anime", 1, "", from as number);
      return "error" in result ? "error" : (result.entry?.progress ?? null);
    };
    assert.equal(await tear(2), 3);
    assert.equal(await tear(2), null);
    assert.equal(await tear(4), null);
    for (const bad of ["3", null, 2.5, {}]) {
      assert.equal(await tear(bad), "error");
    }
    // My list counts one more, whatever it is.
    assert.equal(await tear(), 4);
    assert.deepEqual(await query("select progress from list_entry"), [
      { progress: 4 },
    ]);
  });

  test("only its owner says when something was finished, with a real date", async () => {
    await query(
      `insert into list_entry (user_id, anime_id, status) values
       ('ann', 1, 'completed'), ('ann', 2, 'watching'), ('bob', 1, 'completed')`,
    );
    const days = async () =>
      (
        await query(
          "select concat_ws(' ', user_id, anime_id, finished_on::text) as line from list_entry order by 1",
        )
      ).map(({ line }) => line);
    as(null);
    assert.match(errorOf(await lists.setFinishedOn(1, "2024-05-06")), /signed/);
    as("ann");
    const next = new Date(Date.now() + 3 * 86_400_000).toISOString();
    for (const bad of [
      ...[next.slice(0, 10), "2024-02-30", "yesterday", "", 5, {}, undefined],
      "2024-05-06'; drop table list_entry; --",
    ]) {
      const result = await lists.setFinishedOn(1, bad as string);
      assert.match(errorOf(result), /real date/, String(bad));
    }
    for (const bad of ["1", -1, null, {}]) {
      const result = await lists.setFinishedOn(bad as number, "2024-05-06");
      assert.ok("error" in result, String(bad));
    }
    // It has to be completed.
    assert.match(
      errorOf(await lists.setFinishedOn(2, "2024-05-06")),
      /isn't completed/,
    );
    assert.deepEqual(await days(), ["ann 1", "ann 2", "bob 1"]);
    assert.deepEqual(await lists.setFinishedOn(1, "2024-05-06"), {});
    assert.deepEqual(await days(), ["ann 1 2024-05-06", "ann 2", "bob 1"]);
    assert.deepEqual(await lists.setFinishedOn(1, null), {});
    assert.deepEqual(await days(), ["ann 1", "ann 2", "bob 1"]);
  });

  test("finishing something is today, whatever the browser claims", async () => {
    wait();
    standInForAniList();
    as("ann");
    const done = { status: "completed", score: 9, progress: 1 } as const;
    const today = new Date().toISOString().slice(0, 10);
    const day = async (id: number) =>
      (
        await query(
          "select finished_on::text as day from list_entry where anime_id = $1",
          [id],
        )
      )[0]?.day;
    await lists.saveToList("anime", 1, done, "2001-01-01");
    assert.equal(await day(1), today);
    await lists.saveToList("anime", 2, done, { a: 1 } as unknown as string);
    assert.equal(await day(2), today);
    const before = new Date(Date.now() - 86_400_000).toISOString();
    await lists.saveToList("anime", 3, done, before.slice(0, 10));
    assert.equal(await day(3), before.slice(0, 10));
    // The same goes for tearing off the last episode.
    mock.method(globalThis, "fetch", async (_: string, init: RequestInit) => {
      const { id } = JSON.parse(String(init.body)).variables;
      const Media = { id, status: "FINISHED", episodes: 2, chapters: null };
      return Response.json({ data: { Media } });
    });
    for (const [id, claim, expected] of [
      [11, before.slice(0, 10), before.slice(0, 10)],
      [12, "2001-01-01", today],
      [13, {}, today],
      [14, undefined, today],
    ] as const) {
      await query(
        "insert into list_entry (user_id, anime_id, status, progress) values ('ann', $1, 'watching', 1)",
        [id],
      );
      const result = await lists.finishNext("anime", id, claim as string);
      assert.ok("entry" in result && result.entry?.status === "completed");
      assert.equal(await day(id), expected, String(claim));
    }
  });

  test("a file's finish dates are checked again on the server", async () => {
    wait();
    mock.method(globalThis, "fetch", async () =>
      Response.json({
        data: {
          Page: {
            media: [1, 2, 3].map((id) => ({
              ...{ id: id + 100, idMal: id, status: "FINISHED" },
              ...{ episodes: 12, chapters: null },
            })),
          },
        },
      }),
    );
    as("ann");
    const mal = { title: "A", status: "completed", score: 7, progress: 12 };
    const batch = [
      { ...mal, malId: 1, updatedAt: 0, finishedOn: "2024-05-06" },
      { ...mal, malId: 2, updatedAt: 0, finishedOn: "9999-99-99" },
      { ...mal, malId: 3, updatedAt: 0 }, // From a page that was open before.
    ];
    const saved = await imports.importMalBatch("anime", batch, false);
    assert.ok("added" in saved && saved.added === 3);
    assert.deepEqual(
      await query(
        "select anime_id, finished_on::text as day from list_entry order by 1",
      ),
      [
        { anime_id: 101, day: "2024-05-06" },
        { anime_id: 102, day: null },
        { anime_id: 103, day: null },
      ],
    );
  });
});
