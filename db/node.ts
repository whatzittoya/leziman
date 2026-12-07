/** Database connection usable from Next.js and from plain Node scripts (workers, seed). */
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";

export function createDb(connectionString = process.env.DATABASE_URL, max = 10) {
  const pool = new Pool({ connectionString, max });
  return { db: drizzle(pool, { schema, casing: "snake_case" }), pool };
}

export type Database = ReturnType<typeof createDb>["db"];
export { schema };
