/**
 * Seed a fresh database:  yarn db:seed <admin-username> <admin-password>
 * Creates (or resets the password of) an admin user and the starter form.
 */
import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import * as s from "./schema";
import { createDb } from "./node";
import { seedDefaultForm } from "./seed-form";

try {
  process.loadEnvFile(".env.local");
} catch {}

async function main() {
  const [username, password] = process.argv.slice(2);
  if (!username || !password) {
    console.error("Usage: yarn db:seed <admin-username> <admin-password>");
    process.exit(1);
  }
  const { db, pool } = createDb();

  const passwordHash = await bcrypt.hash(password, 12);
  const existing = await db.query.users.findFirst({ where: eq(s.users.username, username) });
  if (existing) {
    await db.update(s.users).set({ passwordHash, role: "admin" }).where(eq(s.users.id, existing.id));
    console.log(`Updated admin "${username}"`);
  } else {
    await db.insert(s.users).values({ username, passwordHash, role: "admin" });
    console.log(`Created admin "${username}"`);
  }

  const form = await seedDefaultForm(db);
  console.log(form.created ? "Created Default form" : "Default form already exists");
  await pool.end();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
