// Runs before every build. Stops one for the live site when the database hasn't
// had all migrations yet: its pages would break, and this way the version
// that's live now simply stays.
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import pg from "pg";

const JOURNAL = new URL("../drizzle/meta/_journal.json", import.meta.url);

/** The names of the migrations that this database is waiting for. */
export async function missingMigrations(client) {
  const { entries } = JSON.parse(readFileSync(JOURNAL, "utf8"));
  const { rows } = await client
    .query("select max(created_at) as latest from drizzle.__drizzle_migrations")
    .catch((error) => {
      if (error.code === "42P01") return { rows: [{ latest: 0 }] }; // No table.
      throw error;
    });
  // The way drizzle-kit decides what to run.
  return entries
    .filter(({ when }) => when > Number(rows[0].latest ?? 0))
    .map(({ tag }) => tag);
}

async function check() {
  if (existsSync(".env.local")) process.loadEnvFile(".env.local");
  const { DATABASE_URL, VERCEL_ENV } = process.env;
  if (!DATABASE_URL) return;
  let client;
  let missing;
  try {
    client = new pg.Client({
      connectionString: DATABASE_URL,
      connectionTimeoutMillis: 10_000,
      query_timeout: 10_000,
    });
    await client.connect();
    missing = await missingMigrations(client);
  } catch (error) {
    // Being offline for a moment is no reason to stop.
    console.warn(`Could not check the database: ${error.code ?? error.name}`);
    return;
  } finally {
    await client?.end().catch(() => {});
  }
  if (missing.length === 0) return;
  console.error(`The database still needs: ${missing.join(", ")}`);
  console.error("Run npm run db:migrate first. See README.md.");
  if (VERCEL_ENV === "production") process.exitCode = 1;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await check();
