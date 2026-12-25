import assert from "node:assert/strict";
import { test } from "node:test";
import {
  bestRankings,
  countdown,
  describeRelation,
  linkDetail,
  sortRelations,
  runDates,
  runLabel,
  storyTags,
  usefulLinks,
  weekProgress,
  youtubeTrailer,
} from "./media-extras.ts";
import type { MediaDetail } from "./types";

type Ranking = MediaDetail["rankings"][number];
type Link = MediaDetail["externalLinks"][number];
type Tag = MediaDetail["tags"][number];

test("stamps show the widest good ranking of each type", () => {
  const ranking = (values: Partial<Ranking>): Ranking => ({
    rank: 1,
    type: "RATED",
    year: null,
    season: null,
    allTime: false,
    ...values,
  });
  assert.deepEqual(
    bestRankings([
      ranking({ year: 2023, season: "FALL" }),
      ranking({ rank: 3, allTime: true }),
      ranking({ type: "POPULAR", rank: 101, allTime: true }),
      ranking({ type: "POPULAR", rank: 9, year: 2023, season: "FALL" }),
      ranking({ type: "POPULAR", rank: 20, year: 2023 }),
    ]),
    [
      { rank: 3, what: "Highest rated", when: "of all time" },
      { rank: 20, what: "Most popular", when: "of 2023" },
    ],
  );
  const seasonal = ranking({ year: 2026, season: "FALL" });
  assert.equal(bestRankings([seasonal])[0].when, "of Fall 2026");
  assert.deepEqual(bestRankings([ranking({ rank: 500 })]), []);
});

const link = (values: Partial<Link>): Link => ({
  url: "https://a.test",
  site: "Official Site",
  type: "INFO",
  language: null,
  color: null,
  icon: null,
  notes: null,
  isDisabled: false,
  ...values,
});

test("only safe, working links in languages people here read", () => {
  const { watch, official } = usefulLinks([
    link({ url: "https://jp.test", language: "Japanese" }),
    link({ url: "https://en.test", language: "English", type: "SOCIAL" }),
    link({ url: "https://watch.test", type: "STREAMING" }),
    link({ url: "https://kr.test", language: "Korean" }),
    link({ url: "https://off.test", isDisabled: true }),
    link({ url: "javascript:alert(1)//https://" }),
    link({ url: null }),
  ]);
  assert.deepEqual(
    official.map(({ url }) => url),
    ["https://en.test", "https://jp.test"],
  );
  assert.deepEqual(
    watch.map(({ url }) => url),
    ["https://watch.test"],
  );
});

test("links to the same site say how they differ", () => {
  const links = [
    link({ language: "English" }),
    link({ language: "Japanese", notes: "Volumes" }),
    link({ site: "Netflix", notes: "Unneeded" }),
  ];
  assert.deepEqual(
    links.map((it) => linkDetail(it, links)),
    ["English", "Volumes", null],
  );
});

test("tags never spoil the story", () => {
  const tag = (name: string, rank: number, values: Partial<Tag> = {}): Tag => ({
    name,
    rank,
    isGeneralSpoiler: false,
    isMediaSpoiler: false,
    isAdult: false,
    ...values,
  });
  assert.deepEqual(
    storyTags([
      tag("Magic", 80),
      tag("Travel", 95),
      tag("Time Skip", 99, { isMediaSpoiler: true }),
      tag("Twist", 99, { isGeneralSpoiler: true }),
      tag("Adult", 99, { isAdult: true }),
      tag("Barely", 40),
    ]),
    ["Travel", "Magic"],
  );
});

test("a run is as precise as its known dates", () => {
  const date = (year: number | null, month: number | null = null) => ({
    year,
    month,
    day: null,
  });
  const run = (
    startDate: MediaDetail["startDate"],
    endDate: MediaDetail["endDate"],
    status = "FINISHED",
  ) => runDates({ startDate, endDate, status });
  assert.equal(run(date(2023, 9), date(2024, 3)), "Sep 2023 – Mar 2024");
  assert.equal(run(date(2016, 8), date(2016, 8)), "Aug 2016"); // A movie.
  assert.equal(run(date(1999), date(null), "RELEASING"), "Since 1999");
  assert.equal(run(date(2027, 1), date(null), "NOT_YET_RELEASED"), "Jan 2027");
  assert.equal(run(date(1999), date(null)), "1999"); // Ended, but when?
  assert.equal(run(date(null), date(null)), null);
  assert.equal(runLabel("anime", "NOT_YET_RELEASED"), "Airs");
  assert.equal(runLabel("anime", "FINISHED"), "Aired");
  assert.equal(runLabel("manga", "NOT_YET_RELEASED"), "Starts");
  assert.equal(runLabel("manga", null), "Ran");
});

test("the countdown gets finer as it gets closer, and stops at zero", () => {
  const left = (seconds: number) =>
    countdown(1_000_000 + seconds, 1_000_000_000)
      .map((part) => part.join(""))
      .join(" ");
  assert.equal(left(90_061), "1d 1h 1m");
  assert.equal(left(86_400), "1d 0h 0m");
  assert.equal(left(3660), "1h 1m");
  assert.equal(left(3599), "59m 59s");
  assert.equal(left(-5), "0m 0s");
});

test("the train crosses in the week before an episode", () => {
  const day = 86_400;
  assert.equal(weekProgress(7 * day, 0), 0);
  assert.equal(weekProgress(30 * day, 0), 0); // On a break.
  assert.equal(weekProgress(7 * day, 3.5 * day * 1000), 0.5);
  assert.equal(weekProgress(7 * day, 8 * day * 1000), 1);
});

test("only a proper YouTube id becomes a trailer", () => {
  const trailer = (id: string | null, site = "youtube") =>
    youtubeTrailer({ id, site });
  assert.equal(trailer("ZEkwCGJ3o7M"), "ZEkwCGJ3o7M");
  assert.equal(trailer("x8abcde", "dailymotion"), null);
  assert.equal(trailer("a/../b?c"), null);
  assert.equal(trailer(null), null);
  assert.equal(youtubeTrailer(null), null);
});

test("related titles are sorted by kind, then by age", () => {
  type Relation = MediaDetail["relations"]["edges"][number];
  const relation = (
    id: number,
    relationType: string,
    year: number | null,
    more: Partial<Relation["node"]> = {},
  ) =>
    ({
      relationType,
      node: { id, format: "TV", isAdult: false, startDate: { year }, ...more },
    }) as Relation;
  const sorted = sortRelations([
    relation(1, "OTHER", 2024),
    relation(2, "SEQUEL", null),
    relation(3, "SEQUEL", 2026),
    relation(8, "ADAPTATION", 2018, { popularity: 5 }),
    relation(4, "ADAPTATION", 2020, { format: "MANGA", popularity: 90 }),
    relation(5, "PREQUEL", 2025),
    relation(6, "SIDE_STORY", 2023, { isAdult: true }),
    relation(7, "SOMETHING_NEW", 2022),
  ]);
  assert.deepEqual(
    sorted.map(({ node }) => node.id),
    [5, 3, 2, 4, 8, 7, 1],
  );
  const texts = sorted
    .map(describeRelation)
    .map(({ label, detail }) => `${label}: ${detail}`);
  assert.deepEqual(texts.slice(1, 4), [
    "Sequel: TV · 2026",
    "Sequel: TV",
    "Manga: 2020",
  ]);
  assert.equal(texts.at(-1), "TV: 2024");
  assert.equal(
    describeRelation(relation(9, "OTHER", null, { format: null })).label,
    "Other",
  );
  assert.deepEqual(sortRelations([]), []);
});
