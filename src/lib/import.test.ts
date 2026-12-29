import assert from "node:assert/strict";
import { test } from "node:test";
import {
  countStatuses,
  fromAniList,
  importedDate,
  parseAniListName,
  parseBatch,
  parseMalExport,
} from "./import.ts";

const anime = (id: number, status: string, extra = "") => `
  <anime>
    <series_animedb_id>${id}</series_animedb_id>
    <series_title><![CDATA[Show <${id}> & friends]]></series_title>
    <series_episodes>12</series_episodes>
    <my_watched_episodes>5</my_watched_episodes>
    <my_start_date>2020-01-02</my_start_date>
    <my_finish_date>0000-00-00</my_finish_date>
    <my_score>8</my_score>
    <my_status>${status}</my_status>
    ${extra}
  </anime>`;
const file = (body: string) =>
  `<?xml version="1.0" encoding="UTF-8" ?>\n<myanimelist><myinfo><user_name>x</user_name></myinfo>${body}</myanimelist>`;

test("a MyAnimeList export is read", () => {
  const list = parseMalExport(file(anime(5, "Watching")));
  assert.equal(list?.kind, "anime");
  assert.deepEqual(list?.entries, [
    {
      malId: 5,
      title: "Show <5> & friends",
      status: "watching",
      score: 8,
      progress: 5,
      finishedOn: null,
      updatedAt: Date.parse("2020-01-02"),
    },
  ]);
});

test("the best and the missing rating are read", () => {
  const rated = (score: number) =>
    parseMalExport(
      file(
        anime(5, "Completed").replace(">8</my_score>", `>${score}</my_score>`),
      ),
    )?.entries[0].score;
  assert.equal(rated(10), 10);
  assert.equal(rated(0), null);
  assert.equal(rated(11), null);
});

test("so is a manga one", () => {
  const xml = file(`<manga>
    <manga_mangadb_id>13</manga_mangadb_id>
    <manga_title><![CDATA[One Piece]]></manga_title>
    <my_read_volumes>3</my_read_volumes>
    <my_read_chapters>27</my_read_chapters>
    <my_score>9</my_score>
    <my_status>Plan to Read</my_status>
  </manga>`);
  assert.deepEqual(parseMalExport(xml), {
    kind: "manga",
    entries: [
      {
        malId: 13,
        title: "One Piece",
        status: "planning",
        score: 9,
        progress: 27,
        finishedOn: null,
        updatedAt: 0,
      },
    ],
  });
});

test("every status is understood, and unusable entries are left out", () => {
  const statuses = [
    "Completed",
    "On-Hold",
    "On Hold",
    "Dropped",
    "Plan to Watch",
    "3",
    "Nonsense",
  ];
  const body = statuses.map((status, i) => anime(i + 1, status)).join("");
  assert.deepEqual(
    parseMalExport(
      file(`${body}<!-- ${anime(50, "Watching")} -->`),
    )?.entries.map((entry) => entry.status),
    ["completed", "paused", "paused", "dropped", "planning", "paused"],
  );
});

test("a score of 0 means not rated, and half-known dates still count", () => {
  const xml = file(anime(1, "Completed"))
    .replace("<my_score>8", "<my_score>0")
    .replace("0000-00-00", "2019-05-00");
  const [entry] = parseMalExport(xml)?.entries ?? [];
  assert.equal(entry.score, null);
  assert.equal(entry.updatedAt, Date.parse("2019-05-01"));
  assert.equal(entry.finishedOn, "2019-05-01");
});

test("other files are turned down", () => {
  assert.equal(parseMalExport("hello"), null);
  assert.equal(parseMalExport(file("")), null);
});

test("batches from the browser are checked", () => {
  const entry = parseMalExport(file(anime(5, "Watching")))!.entries[0];
  assert.ok(parseBatch([entry]));
  for (const bad of [
    null,
    [],
    [null],
    Array(51).fill(entry),
    [{ ...entry, malId: "5" }],
    [{ ...entry, title: 1 }],
    [{ ...entry, updatedAt: null }],
  ]) {
    assert.equal(parseBatch(bad), null);
  }
});

test("dates can't be in the future", () => {
  assert.equal(importedDate(2000, 1000).getTime(), 1000);
  assert.equal(importedDate(-5, 1000).getTime(), 0);
});

test("AniList entries are translated", () => {
  assert.deepEqual(
    fromAniList({ status: "REPEATING", score: 0, progress: 3 }),
    { status: "completed", score: null, progress: 3 },
  );
  assert.equal(
    fromAniList({ status: "CURRENT", score: 7, progress: null })?.score,
    7,
  );
  assert.equal(fromAniList({ status: null, score: 7, progress: 1 }), null);
});

test("AniList names can be typed or pasted", () => {
  for (const name of [
    "Spike71",
    " @Spike71 ",
    "https://anilist.co/user/Spike71/animelist",
    "anilist.co/user/Spike71",
  ]) {
    assert.equal(parseAniListName(name), "Spike71");
  }
  for (const bad of ["", "a", "two words", "https://example.com/user/x1", 5]) {
    assert.equal(parseAniListName(bad), null);
  }
});

test("statuses are counted in list order", () => {
  assert.deepEqual(
    countStatuses([
      { status: "dropped" },
      { status: "watching" },
      { status: "dropped" },
    ]),
    [
      { status: "watching", count: 1 },
      { status: "dropped", count: 2 },
    ],
  );
});
