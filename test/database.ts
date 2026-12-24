import { randomBytes } from "node:crypto";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";

const SERVER = process.env.TEST_DATABASE_URL;
if (!SERVER && process.env.CI) {
  // Or a check could pass without having checked much.
  throw new Error("TEST_DATABASE_URL is not set");
}

/** For the options of a test that needs a database. */
export const NEEDS_DATABASE = { skip: !SERVER && "no TEST_DATABASE_URL" };

/**
 * Makes a database of its own for a test file, with every table, and points the
 * site's code at it. Call before importing any of that code.
 */
export async function createTestDatabase() {
  const name = `anistub_test_${randomBytes(6).toString("hex")}`;
  const admin = new pg.Client(SERVER);
  await admin.connect();
  await admin.query(`create database ${name}`);
  const url = new URL(SERVER!);
  url.pathname = `/${name}`;
  process.env.DATABASE_URL = url.href;
  const pool = new pg.Pool({
    connectionString: url.href,
    application_name: "test",
  });
  try {
    await migrate(drizzle(pool), { migrationsFolder: "drizzle" });
  } catch (error) {
    // Open connections would keep the tests from ever ending.
    await pool.end();
    await admin.query(`drop database ${name}`);
    await admin.end();
    throw error;
  }
  return {
    pool,
    async drop() {
      const { getDb } = await import("../src/db/index.ts");
      await getDb()?.$client.end();
      await pool.end();
      await admin.query(`drop database if exists ${name}`);
      await admin.end();
    },
  };
}
