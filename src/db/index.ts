import "server-only";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";

function connect(connectionString: string) {
  const pool = new Pool({
    connectionString,
    // Each server has its own, and the database only takes about 100.
    max: 5,
    // Rather than leaving pages waiting while the database is away.
    connectionTimeoutMillis: 10_000,
    // Notices connections that went silent without closing.
    keepAlive: true,
    keepAliveInitialDelayMillis: 10_000,
  });
  // The database may close connections whenever it likes. Without anyone
  // listening, Node.js stops the whole server over that. The pool replaces the
  // connection, and a query that was running fails by itself.
  const log = (error: Error) =>
    console.error("Lost a database connection:", error.message);
  pool.on("error", log);
  pool.on("connect", (client) => {
    client.on("error", log);
  });
  return drizzle(pool, { schema });
}

let db: ReturnType<typeof connect> | undefined;

/** Null until DATABASE_URL is set; browsing works without a database. */
export function getDb() {
  const url = process.env.DATABASE_URL;
  return url ? (db ??= connect(url)) : null;
}
