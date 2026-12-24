import assert from "node:assert/strict";
import { mock, test } from "node:test";
import { inspect } from "node:util";
import { DrizzleQueryError } from "drizzle-orm/errors";
import { hideValuesInLogs, withoutValues } from "./log.ts";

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
  assert.deepEqual(withoutValues(thing), thing);
  const date = new Date();
  assert.equal(withoutValues(date), date);
  const copy = withoutValues(new TypeError("x is not a function")) as Error;
  assert.match(copy.stack!, /^TypeError: x is not a function\n +at /);
});

test("values also stay out from inside other things", () => {
  const error = new DrizzleQueryError("select $1", ["MY SECRET"]);
  const cause = { error };
  for (const thrown of [
    [error],
    { error },
    new Error("Oops", { cause }),
    new AggregateError([error, new Error("Offline")], "All failed"),
    new Error('invalid input syntax for type uuid: "MY SECRET "really""'),
  ]) {
    const logged = inspect(withoutValues(thrown), { depth: 9 });
    assert.doesNotMatch(logged, /SECRET|really/);
    assert.match(logged, /select|invalid input syntax for type uuid/);
  }
  const loop: { self?: unknown } = {};
  loop.self = loop;
  assert.ok(withoutValues(loop));
});

test("the console itself leaves values out, and never throws", () => {
  const written: unknown[][] = [];
  const levels = ["error", "warn", "log"] as const;
  const mocks = levels.map((level) =>
    mock.method(console, level, (...values: unknown[]) => {
      written.push(values);
    }),
  );
  try {
    hideValuesInLogs();
    for (const level of levels) {
      console[level](
        "Oops",
        new DrizzleQueryError("select $1", ["MY SECRET"]),
        Object.assign(new Error("Odd"), { stack: 5 }),
      );
    }
  } finally {
    for (const { mock } of mocks) mock.restore();
  }
  assert.equal(written.length, levels.length);
  assert.doesNotMatch(inspect(written, { depth: 9 }), /SECRET/);
  assert.match(inspect(written), /Oops[\s\S]*Failed query: select/);
});

test("a long text can't hold up the server", () => {
  for (const part of ["Failed query: ", "invalid input ", "\n    ", "x"]) {
    const long = part.repeat(3_000_000 / part.length);
    const start = performance.now();
    for (const value of [long, new Error(long), { long }]) {
      assert.ok(inspect(withoutValues(value)).length < 50_000);
    }
    // It took minutes with a search that starts over at every match.
    assert.ok(performance.now() - start < 2_000, part);
  }
  const cut = `Failed query: ${"x".repeat(9_980)}\nparams: MY SECRET`;
  assert.doesNotMatch(String(withoutValues(cut)), /SECRET/);
});

test("the live site switches this on when it starts", async () => {
  const { register } = await import("../instrumentation.ts");
  const { NEXT_RUNTIME, NODE_ENV } = process.env;
  const written: unknown[] = [];
  const error = mock.method(console, "error", (...values: unknown[]) => {
    written.push(...values);
  });
  const others = [
    mock.method(console, "warn", () => {}),
    mock.method(console, "log", () => {}),
  ];
  try {
    Object.assign(process.env, {
      NEXT_RUNTIME: "nodejs",
      NODE_ENV: "production",
    });
    await register();
    console.error(new DrizzleQueryError("select $1", ["MY SECRET"]));
  } finally {
    for (const { mock } of [error, ...others]) mock.restore();
    for (const [key, value] of Object.entries({ NEXT_RUNTIME, NODE_ENV })) {
      if (value === undefined) delete process.env[key];
      else Object.assign(process.env, { [key]: value });
    }
  }
  assert.match(inspect(written), /Failed query: select/);
  assert.doesNotMatch(inspect(written), /SECRET/);
});
