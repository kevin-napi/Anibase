import "server-only";
import { drizzle } from "drizzle-orm/node-postgres";
import * as schema from "./schema";

function connect(url: string) {
  return drizzle(url, { schema });
}

let db: ReturnType<typeof connect> | undefined;

/** Null until DATABASE_URL is set; browsing works without a database. */
export function getDb() {
  const url = process.env.DATABASE_URL;
  return url ? (db ??= connect(url)) : null;
}
