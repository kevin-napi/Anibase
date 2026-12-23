import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { readableAccent } from "./accent.ts";
import {
  browseRows,
  dailyGenre,
  DRAW_SIZE,
  GENRE_TICKETS,
  hourlyDraw,
  pickOne,
  startingPoints,
  TICKET_CAST,
} from "./browse.ts";
import { GENRES, parseFilters, searchHref } from "./search.ts";

const DAY = 86_400_000;
const at = (date: string) => new Date(`${date}T12:00:00Z`);

test("every genre but Ecchi has a ticket, with someone else on each", () => {
  assert.deepEqual(
    GENRE_TICKETS.map(({ genre }) => genre),
    GENRES.filter((genre) => genre !== "Ecchi"),
  );
  assert.equal(new Set(TICKET_CAST).size, 2 * GENRE_TICKETS.length);
});

test("every ticket has a color that dark text can be read on", () => {
  const css = readFileSync(new URL("../app/globals.css", import.meta.url), {
    encoding: "utf8",
  });
  for (const { tint } of GENRE_TICKETS) {
    const color = css.match(
      new RegExp(`\\[data-tint="${tint}"\\] \\{\\s*--tint: (#\\w{6});`),
    )?.[1];
    assert.ok(color, tint);
    // It lightens colors that are too dark.
    assert.equal(readableAccent(color), color, tint);
  }
});

test("the daily genre changes at midnight UTC and takes turns", () => {
  const start = Date.parse("2026-12-23T00:00:00Z");
  const genreAt = (time: number) => dailyGenre("anime", new Date(time)).genre;
  assert.equal(genreAt(start), genreAt(start + DAY - 1));
  const turns = GENRE_TICKETS.map((_, i) => genreAt(start + i * DAY));
  assert.equal(new Set(turns).size, GENRE_TICKETS.length);
  for (let i = 0; i < GENRE_TICKETS.length; i++) {
    const date = new Date(start + i * DAY);
    assert.notEqual(dailyGenre("anime", date), dailyGenre("manga", date));
  }
});

test("rows fit the kind and the date, and lead to searches that exist", () => {
  const ids = (kind: "anime" | "manga") =>
    browseRows(kind, at("2026-12-23")).map(({ id }) => id);
  assert.deepEqual(ids("anime"), ["trending", "season", "best", "daily"]);
  assert.deepEqual(ids("manga"), [
    "trending",
    "new",
    "finished",
    "best",
    "daily",
  ]);
  for (const kind of ["anime", "manga"] as const) {
    for (const { filters } of browseRows(kind, at("2026-12-23"))) {
      const href = searchHref(filters, kind);
      const params = new URL(href, "http://x").searchParams;
      const parsed = parseFilters(Object.fromEntries(params), kind);
      assert.equal(searchHref(parsed, kind), href);
    }
  }
  assert.deepEqual(browseRows("anime", at("2027-01-01"))[1].filters, {
    season: "WINTER",
    year: 2027,
    status: "RELEASING",
  });
});

test("early in the year, new manga are last year's", () => {
  const year = (date: string) => browseRows("manga", at(date))[1].filters.year;
  assert.equal(year("2026-12-31"), 2026);
  assert.equal(year("2027-03-31"), 2026);
  assert.equal(year("2027-04-01"), 2027);
});

test("within an hour, surprises come from the same few titles", () => {
  const ids = Array.from({ length: 90 }, (_, i) => i + 1);
  const draw = hourlyDraw(ids, new Date("2026-12-23T10:00:00Z"));
  assert.equal(new Set(draw).size, DRAW_SIZE);
  assert.deepEqual(
    hourlyDraw(ids.toReversed(), new Date("2026-12-23T10:59:59Z")),
    draw,
  );
  assert.notDeepEqual(hourlyDraw(ids, new Date("2026-12-23T11:00:00Z")), draw);
  // Over a month, everything comes up.
  const seen = new Set(
    Array.from({ length: 30 * 24 }, (_, hour) =>
      hourlyDraw(ids, new Date(hour * 3_600_000)),
    ).flat(),
  );
  assert.equal(seen.size, ids.length);
});

test("picks the first to the last, or nothing from nothing", () => {
  assert.equal(pickOne([5, 6, 7], 0), 5);
  assert.equal(pickOne([5, 6, 7], 0.999), 7);
  assert.equal(pickOne([], 0.5), undefined);
});

test("surprises are never a sequel, and nothing is in there twice", () => {
  const media = (id: number, ...types: string[]) => ({
    id,
    relations: { edges: types.map((relationType) => ({ relationType })) },
  });
  assert.deepEqual(
    startingPoints([
      media(1),
      media(2, "ADAPTATION", "PREQUEL"),
      media(3, "SEQUEL"),
      media(4, "PARENT"),
      media(1),
    ]),
    [1, 3],
  );
});
