import assert from "node:assert/strict";
import { test } from "node:test";
import { inspect } from "node:util";
import { DrizzleQueryError } from "drizzle-orm/errors";
import { withoutValues } from "./log.ts";

test("logs say what went wrong, without what someone was saving", () => {
  const cause = Object.assign(new Error("duplicate key"), {
    code: "23505",
    detail: "Key (body)=(MY SECRET) already exists.",
  });
  const secret = "MY SECRET\n    at the end of it\nMY SECRET";
  const error = new DrizzleQueryError(
    'insert into "message" values ($1)',
    [secret],
    cause,
  );
  const outer = new Error("Could not send", { cause: error });
  for (const thrown of [error, outer]) {
    const logged = inspect(withoutValues(thrown), { depth: 9 });
    assert.doesNotMatch(logged, /SECRET|the end of it/);
    assert.match(logged, /insert into "message"/);
    assert.match(logged, /duplicate key/);
    assert.match(logged, /23505/);
    assert.match(logged, /log\.test\.ts/); // Where it happened.
  }
  assert.doesNotMatch(
    String(withoutValues(`Oops: ${error.message}`)),
    /SECRET/,
  );
});

test("other things are logged as they are", () => {
  assert.equal(withoutValues("Hi"), "Hi");
  const thing = { a: 1 };
  assert.equal(withoutValues(thing), thing);
  const copy = withoutValues(new TypeError("x is not a function")) as Error;
  assert.match(copy.stack!, /^TypeError: x is not a function\n +at /);
});
