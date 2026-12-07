"use server";

import bcrypt from "bcryptjs";
import { asc, eq } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { clearSessionCookie, getSession, setSessionCookie } from "@/lib/auth/session";
import { adminOnly, doc } from "./_shared";

type Role = "admin" | "user";

const publicUser = (u: typeof s.users.$inferSelect) => {
  const { passwordHash: _omit, ...rest } = u;
  return doc(rest);
};

// --- Session ---------------------------------------------------------------------

/** Verifies credentials and issues the signed session cookie. */
export async function signIn({ username, password }: { username: string; password: string }) {
  const user = await db.query.users.findFirst({ where: eq(s.users.username, username.trim()) });
  const ok = user ? await bcrypt.compare(password, user.passwordHash) : false;
  if (!user || !ok) return { ok: false as const, error: "Invalid username or password" };
  await setSessionCookie(user.id, user.role);
  return { ok: true as const, userId: user.id, role: user.role, user: publicUser(user) };
}

export async function signOut() {
  await clearSessionCookie();
}

/** The signed-in user (from the cookie), or null. */
export async function currentUser() {
  const session = await getSession();
  if (!session) return null;
  const user = await db.query.users.findFirst({ where: eq(s.users.id, session.userId) });
  return user ? publicUser(user) : null;
}

// --- Admin user management ---------------------------------------------------------

export async function listUsers() {
  await adminOnly();
  const rows = await db.select().from(s.users).orderBy(asc(s.users.username));
  return rows.map(publicUser);
}

export async function createUser({ username, password, role }: { username: string; password: string; role: Role }) {
  await adminOnly();
  if (!username.trim() || password.length < 6) throw new Error("Username and a 6+ character password are required");
  const existing = await db.query.users.findFirst({ where: eq(s.users.username, username.trim()) });
  if (existing) throw new Error("Username already exists");
  const [row] = await db
    .insert(s.users)
    .values({ username: username.trim(), passwordHash: await bcrypt.hash(password, 12), role })
    .returning({ id: s.users.id });
  return row.id;
}

export async function updateUser({
  id,
  username,
  password,
  role,
}: {
  id: string;
  username: string;
  password?: string;
  role: Role;
}) {
  await adminOnly();
  const patch: Partial<typeof s.users.$inferInsert> = { username: username.trim(), role };
  if (password) patch.passwordHash = await bcrypt.hash(password, 12);
  await db.update(s.users).set(patch).where(eq(s.users.id, id));
}

export async function deleteUser({ id }: { id: string }) {
  const me = await adminOnly();
  if (me.userId === id) throw new Error("You cannot delete your own account");
  await db.delete(s.users).where(eq(s.users.id, id));
}
