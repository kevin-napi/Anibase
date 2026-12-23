import assert from "node:assert/strict";
import { test } from "node:test";
import { companyAnime, toCompanies, type StudioNode } from "./companies.ts";
import type { AnimeSummary } from "./types";

type Work = StudioNode["media"]["nodes"][number];

const work = (title: string, isAdult = false) =>
  ({
    isAdult,
    title: { english: title, romaji: title },
    coverImage: { large: `${title}.jpg`, extraLarge: `${title}.jpg` },
  }) as unknown as Work;
const studio = (id: number, ...nodes: Work[]) =>
  ({ id, name: `Studio ${id}`, media: { nodes } }) as StudioNode;

test("companies never show adult work", () => {
  const found = toCompanies([
    studio(1, work("A"), work("Adult", true), work("B")),
    studio(2, work("Adult", true), work("C")),
    studio(3),
  ]);
  assert.deepEqual(
    found.map(({ id }) => id),
    [1],
  );
  assert.match(JSON.stringify(found), /A.*B/);
  assert.doesNotMatch(JSON.stringify(found), /Adult/);
});

test("a company's anime show once each, without adult ones", () => {
  const anime = (id: number, isAdult = false) =>
    ({ id, isAdult }) as AnimeSummary & { isAdult: boolean };
  const nodes = [anime(1), anime(2), anime(1), anime(3, true)];
  assert.deepEqual(
    companyAnime(anime(1), nodes)?.map(({ id }) => id),
    [1, 2],
  );
  assert.equal(companyAnime(anime(3, true), nodes), null);
  assert.deepEqual(companyAnime(undefined, []), []);
});
