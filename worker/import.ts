/**
 * Import a Google Drive folder into the library.
 *
 *   npx tsx worker/import.ts <driveFolderId> [--root "Arsip Drive"] [--limit 50] [--concurrency 4] [--dry-run]
 *
 * For every file: download → SHA-256 → store once in S3 (duplicates become extra
 * `file_sources`) → mirror its folder as nested collections under --root → auto-tag
 * from name/path rules → status "queued" for worker/extract.ts.
 * Re-running is safe: files whose Drive id + md5 were already imported are skipped.
 */
import "./env";
import { eq } from "drizzle-orm";
import * as s from "@/db/schema";
import { storeBuffer } from "@/lib/library/ingest";
import { classify } from "@/lib/library/rules";
import { addToCollection, applyTags, ensureCollectionPath, refreshSearchText } from "@/lib/library/organize";
import { arg, createDb, extensionFor, flag, fmtBytes, pool } from "./common";
import { downloadFile, driveClient, walkFolder, type DriveFile } from "./drive";

const MAX_BYTES = 200 * 1024 * 1024;

async function main() {
  const folderId = process.argv[2];
  if (!folderId || folderId.startsWith("--")) {
    console.error("Usage: npx tsx worker/import.ts <driveFolderId> [--root \"Arsip Drive\"] [--limit N] [--concurrency 4] [--dry-run]");
    process.exit(1);
  }
  const rootCollection = arg("root", "Arsip Drive")!;
  const limit = Number(arg("limit", "0"));
  const concurrency = Number(arg("concurrency", "4"));
  const dryRun = flag("dry-run");

  const drive = driveClient();
  const { db, pool: pg } = createDb(undefined, concurrency + 2);

  console.log(`Listing Drive folder ${folderId}…`);
  const t0 = Date.now();
  const { rootName, files: all } = await walkFolder(drive, folderId);
  const files = limit ? all.slice(0, limit) : all;
  const total = files.reduce((n, f) => n + (f.size ?? 0), 0);
  console.log(`"${rootName}": ${all.length} files (${fmtBytes(total)}) in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
  if (dryRun) {
    for (const f of files.slice(0, 20)) console.log("  ", [...f.folders, f.name].join(" / "));
    await pg.end();
    return;
  }

  const stats = { stored: 0, duplicate: 0, unchanged: 0, failed: 0, bytes: 0 };
  const touched = new Set<string>();

  await pool(files, concurrency, async (f: DriveFile, i) => {
    const label = `[${i + 1}/${files.length}] ${f.folders.slice(1).join("/")}/${f.name}`;
    try {
      const prior = await db.query.fileSources.findFirst({ where: eq(s.fileSources.driveFileId, f.id) });
      if (prior && f.md5 && prior.driveMd5 === f.md5) {
        stats.unchanged++;
        await organize(prior.fileId, f);
        touched.add(prior.fileId);
        return;
      }
      if (f.size && f.size > MAX_BYTES) throw new Error(`too large (${fmtBytes(f.size)})`);

      const { data, mime, ext: exportExt } = await downloadFile(drive, f);
      const ext = exportExt ?? extensionFor(f.name, mime);
      const displayName = exportExt && !f.name.toLowerCase().endsWith(`.${exportExt}`) ? `${f.name}.${exportExt}` : f.name;
      const stored = await storeBuffer(db, { data, name: displayName, mime, ext, folders: f.folders });
      if (stored.duplicate) stats.duplicate++;
      else {
        stats.stored++;
        stats.bytes += stored.bytes;
      }

      await db
        .insert(s.fileSources)
        .values({
          fileId: stored.id,
          driveFileId: f.id,
          driveMd5: f.md5,
          originalPath: f.folders.join(" / "),
          originalName: f.name,
        })
        .onConflictDoUpdate({
          target: s.fileSources.driveFileId,
          set: { fileId: stored.id, driveMd5: f.md5, originalPath: f.folders.join(" / "), originalName: f.name },
        });
      await organize(stored.id, f);
      touched.add(stored.id);
      if ((i + 1) % 25 === 0 || i + 1 === files.length) {
        console.log(`${label}  — stored ${stats.stored}, dup ${stats.duplicate}, unchanged ${stats.unchanged}, failed ${stats.failed}`);
      }
    } catch (err) {
      stats.failed++;
      console.error(`FAILED ${label}: ${err instanceof Error ? err.message : err}`);
    }
  });

  async function organize(fileId: string, f: DriveFile) {
    const c = classify(f.name, f.folders);
    await applyTags(db, fileId, c.tags);
    const collectionId = await ensureCollectionPath(db, [rootCollection, ...f.folders]);
    await addToCollection(db, collectionId, fileId);
  }

  const ids = [...touched];
  for (let i = 0; i < ids.length; i += 500) await refreshSearchText(db, ids.slice(i, i + 500));

  console.log(
    `\nDone in ${((Date.now() - t0) / 1000).toFixed(0)}s: ${stats.stored} new (${fmtBytes(stats.bytes)}), ` +
      `${stats.duplicate} duplicates merged, ${stats.unchanged} unchanged, ${stats.failed} failed.\n` +
      `Next: npx tsx worker/extract.ts   (text + OCR)`,
  );
  await pg.end();
  if (stats.failed) process.exitCode = 1;
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
