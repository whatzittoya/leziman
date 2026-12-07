import "server-only";

import { requireUser, type SessionUser } from "@/lib/auth/session";

export type Id<_T extends string = string> = string;

type Plain = Record<string, unknown>;
type Docified<T> = { _id: string } & {
  [K in keyof Omit<T, "id">]: T[K] extends Date ? number : T[K] extends Date | null ? number | null : T[K];
};

/** Row → client document: `id` becomes `_id`, Dates become epoch ms (matches the old Convex shape). */
export function doc<T extends { id: string }>(row: T): Docified<T> {
  const out: Plain = { _id: row.id };
  for (const [k, v] of Object.entries(row) as [string, unknown][]) {
    if (k === "id") continue;
    out[k] = v instanceof Date ? v.getTime() : v;
  }
  return out as Docified<T>;
}

export const docs = <T extends { id: string }>(rows: T[]) => rows.map(doc);

/** Question rows keep the legacy `pilihan_jawaban` field name the UI uses. */
export function questionDoc<T extends { id: string; pilihanJawaban: string }>(row: T) {
  const { pilihanJawaban, ...rest } = row;
  return { ...doc(rest as Omit<T, "pilihanJawaban"> & { id: string }), pilihan_jawaban: pilihanJawaban };
}

export const signedIn = () => requireUser();
export const adminOnly = () => requireUser("admin");

/**
 * The user whose submissions are being read/written. Regular users always act as
 * themselves; admins may act on behalf of another user (imports, review).
 */
export async function actingUser(requested?: string | null): Promise<SessionUser & { actingAs: string }> {
  const s = await requireUser();
  const actingAs = requested && s.role === "admin" ? requested : s.userId;
  return { ...s, actingAs };
}
