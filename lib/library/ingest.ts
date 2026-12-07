/**
 * Node-safe: store a file's bytes as a library file (content-addressed, deduplicated by SHA-256).
 * Shared by worker/import.ts (Drive) and worker/import-local.ts (local folders).
 */
import { createHash } from "node:crypto";
import { eq } from "drizzle-orm";
import type { Database } from "@/db/node";
import * as s from "@/db/schema";
import { blobPath, objectExists, uploadObject, uploadStream } from "@/lib/s3/core";
import { classify } from "./rules";

export type StoredFile = { id: string; duplicate: boolean; bytes: number };

/**
 * Store `data` once. If a file with the same SHA-256 exists, reuse it (`duplicate: true`).
 * New rows start as `queued` for the extract worker, with doc type / year / unit from the name rules.
 */
export async function storeBuffer(
  db: Database,
  input: { data: Buffer; name: string; mime: string; ext: string; folders: string[]; restricted?: boolean },
): Promise<StoredFile> {
  const { data, name, mime, ext, folders } = input;
  const sha256 = createHash("sha256").update(data).digest("hex");

  const existing = await db.query.libraryFiles.findFirst({ where: eq(s.libraryFiles.sha256, sha256) });
  if (existing) {
    if (input.restricted && !existing.restricted) {
      await db.update(s.libraryFiles).set({ restricted: true }).where(eq(s.libraryFiles.id, existing.id));
    }
    return { id: existing.id, duplicate: true, bytes: 0 };
  }

  const key = blobPath(sha256, ext);
  if (!(await objectExists(key))) {
    if (data.length > 8 * 1024 * 1024) await uploadStream(key, data, mime);
    else await uploadObject(key, data, mime);
  }
  const c = classify(name, folders);
  const [row] = await db
    .insert(s.libraryFiles)
    .values({
      sha256,
      s3Key: key,
      name,
      mime,
      size: data.length,
      docType: c.docType,
      year: c.year,
      unit: c.unit,
      status: "queued",
      restricted: input.restricted ?? false,
    })
    .onConflictDoNothing({ target: s.libraryFiles.sha256 })
    .returning({ id: s.libraryFiles.id });
  if (row) return { id: row.id, duplicate: false, bytes: data.length };

  // Lost a race with a parallel insert of the same content.
  const again = await db.query.libraryFiles.findFirst({ where: eq(s.libraryFiles.sha256, sha256) });
  if (!again) throw new Error("insert failed");
  return { id: again.id, duplicate: true, bytes: 0 };
}
