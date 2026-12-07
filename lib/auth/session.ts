import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

/**
 * Minimal signed-cookie session so server routes (S3 presign, search, MCP)
 * can trust who is calling. Format: base64url(json).base64url(hmac-sha256).
 */
export const SESSION_COOKIE = "lez_session";
const MAX_AGE_SECONDS = 60 * 60 * 24 * 7;

export type SessionUser = { userId: string; role: "admin" | "user"; exp: number };

function secret(): string {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 32) throw new Error("SESSION_SECRET must be set (32+ chars)");
  return s;
}

const sign = (payload: string) =>
  createHmac("sha256", secret()).update(payload).digest("base64url");

export function encodeSession(userId: string, role: SessionUser["role"]): string {
  const body: SessionUser = { userId, role, exp: Math.floor(Date.now() / 1000) + MAX_AGE_SECONDS };
  const payload = Buffer.from(JSON.stringify(body)).toString("base64url");
  return `${payload}.${sign(payload)}`;
}

export function decodeSession(token: string | undefined): SessionUser | null {
  if (!token) return null;
  const [payload, sig] = token.split(".");
  if (!payload || !sig) return null;
  const expected = Buffer.from(sign(payload));
  const given = Buffer.from(sig);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString()) as SessionUser;
    if (data.exp < Math.floor(Date.now() / 1000)) return null;
    return data;
  } catch {
    return null;
  }
}

export async function setSessionCookie(userId: string, role: SessionUser["role"]) {
  (await cookies()).set(SESSION_COOKIE, encodeSession(userId, role), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: MAX_AGE_SECONDS,
  });
}

export async function clearSessionCookie() {
  (await cookies()).delete(SESSION_COOKIE);
}

export async function getSession(): Promise<SessionUser | null> {
  return decodeSession((await cookies()).get(SESSION_COOKIE)?.value);
}

export class UnauthorizedError extends Error {
  status = 401;
}

/** Use at the top of every route handler / server action that touches S3 or search. */
export async function requireUser(role?: "admin"): Promise<SessionUser> {
  const s = await getSession();
  if (!s) throw new UnauthorizedError("Not signed in");
  if (role === "admin" && s.role !== "admin") throw new UnauthorizedError("Admin only");
  return s;
}
