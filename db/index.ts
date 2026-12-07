import "server-only";

import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { schema, type Database } from "./node";

const globalForDb = globalThis as unknown as { lezPool?: Pool };

// Reuse one connection pool across hot reloads in dev, but rebuild the Drizzle
// instance each time so schema changes (new columns) are picked up without a restart.
const pool = globalForDb.lezPool ?? new Pool({ connectionString: process.env.DATABASE_URL, max: 10 });
if (process.env.NODE_ENV !== "production") globalForDb.lezPool = pool;

export const db: Database = drizzle(pool, { schema, casing: "snake_case" });
export { schema };
export type DB = Database;
