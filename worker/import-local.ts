/**
 * Import a local folder (e.g. a synced Google Drive folder) into the library.
 *
 *   npx tsx worker/import-local.ts "<absolute folder path>" [--root "Arsip Drive"]
 *       [--restrict "<sub-path>"]... [--limit N] [--concurrency 4] [--dry-run]
 *
 * Same result as worker/import.ts: files stored once by SHA-256 (duplicates become extra
 * `file_sources`), folders mirrored as collections under --root, rule tags, status "queued".
 * Files whose folder path contains any --restrict value are marked restricted (admins only).
 * Re-running is safe: sources are unique per (file, path, name).
 */
import "./env";
import { open, readdir, readFile, stat } from "node:fs/promises";
import path from "node:path";
import * as s from "@/db/schema";
import { classify } from "@/lib/library/rules";
import { storeBuffer } from "@/lib/library/ingest";
import { addToCollection, applyTags, ensureCollectionPath, refreshSearchText } from "@/lib/library/organize";
import { arg, createDb, flag, fmtBytes, pool } from "./common";

const MAX_BYTES = 200 * 1024 * 1024;
const MIME_BY_EXT: Record<string, string> = {
  pdf: "application/pdf",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xls: "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ppt: "application/vnd.ms-powerpoint",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
};
const JUNK = (name: string) =>
  name === ".DS_Store" || name === "Icon\r" || name.toLowerCase() === "desktop.ini" ||
  name.startsWith("~$") || name.startsWith(".~lock") || name.toLowerCase().endsWith(".tmp");

type LocalFile = { abs: string; name: string; folders: string[]; size: number; ext: string; mime: string };

function argsAll(name: string): string[] {
  const out: string[] = [];
  process.argv.forEach((a, i) => {
    if (a === `--${name}` && process.argv[i + 1]) out.push(process.argv[i + 1]);
  });
  return out;
}

/** Recognise a file by its first bytes when the name has no usable extension. */
async function sniff(abs: string): Promise<string> {
  const fh = await open(abs, "r");
  try {
    const buf = Buffer.alloc(8);
    await fh.read(buf, 0, 8, 0);
    if (buf.subarray(0, 5).toString("latin1") === "%PDF-") return "pdf";
    if (buf[0] === 0x89 && buf.subarray(1, 4).toString("latin1") === "PNG") return "png";
    if (buf[0] === 0xff && buf[1] === 0xd8) return "jpg";
    return "";
  } finally {
    await fh.close();
  }
}

async function walk(root: string) {
  const rootName = path.basename(root);
  const files: LocalFile[] = [];
  const skipped: string[] = [];
  async function go(dir: string, folders: string[]) {
    const entries = await readdir(dir, { withFileTypes: true });
    entries.sort((a, b) => a.name.localeCompare(b.name));
    for (const e of entries) {
      const abs = path.join(dir, e.name);
      if (e.isDirectory()) {
        await go(abs, [...folders, e.name]);
        continue;
      }
      if (!e.isFile() || JUNK(e.name)) continue;
      const st = await stat(abs);
      if (st.size === 0) continue;
      let ext = /\.([a-z0-9]{1,5})$/i.exec(e.name)?.[1]?.toLowerCase() ?? "";
      if (!MIME_BY_EXT[ext]) ext = await sniff(abs); // e.g. a PDF saved without ".pdf"
      const mime = MIME_BY_EXT[ext];
      if (!mime) {
        skipped.push([...folders, e.name].join(" / "));
        continue;
      }
      files.push({ abs, name: e.name, folders, size: st.size, ext: ext === "jpeg" ? "jpg" : ext, mime });
    }
  }
  await go(root, [rootName]);
  return { rootName, files, skipped };
}

async function main() {
  const folder = process.argv[2];
  if (!folder || folder.startsWith("--") || !path.isAbsolute(folder)) {
    console.error('Usage: npx tsx worker/import-local.ts "<absolute folder path>" [--root "Arsip Drive"] [--restrict "<sub-path>"]... [--limit N] [--concurrency 4] [--dry-run]');
    process.exit(1);
  }
  const rootCollection = arg("root", "Arsip Drive")!;
  const restrict = argsAll("restrict");
  const limit = Number(arg("limit", "0"));
  const concurrency = Number(arg("concurrency", "4"));
  const dryRun = flag("dry-run");

  const t0 = Date.now();
  const { rootName, files: all, skipped } = await walk(folder);
  const files = limit ? all.slice(0, limit) : all;
  const total = files.reduce((n, f) => n + f.size, 0);
  const isRestricted = (f: LocalFile) => {
    const p = [...f.folders, f.name].join(" / ");
    return restrict.some((r) => p.includes(r));
  };
  console.log(`"${rootName}": ${all.length} files (${fmtBytes(total)}), ${skipped.length} skipped by type, ${files.filter(isRestricted).length} restricted`);
  for (const sk of skipped) console.log(`  skipped: ${sk}`);
  if (dryRun) {
    for (const f of files.slice(0, 20)) console.log("  ", [...f.folders, f.name].join(" / "), isRestricted(f) ? "[restricted]" : "");
    return;
  }

  const { db, pool: pg } = createDb(undefined, concurrency + 2);
  const stats = { stored: 0, duplicate: 0, failed: 0, bytes: 0 };
  const touched = new Set<string>();

  await pool(files, concurrency, async (f, i) => {
    const label = `[${i + 1}/${files.length}] ${[...f.folders.slice(1), f.name].join("/")}`;
    try {
      if (f.size > MAX_BYTES) throw new Error(`too large (${fmtBytes(f.size)})`);
      const data = await readFile(f.abs);
      const restricted = isRestricted(f);
      const name = f.ext === "pdf" && !/\.pdf$/i.test(f.name) ? `${f.name}.pdf` : f.name;
      const stored = await storeBuffer(db, { data, name, mime: f.mime, ext: f.ext, folders: f.folders, restricted });
      if (stored.duplicate) stats.duplicate++;
      else {
        stats.stored++;
        stats.bytes += stored.bytes;
      }
      await db
        .insert(s.fileSources)
        .values({ fileId: stored.id, originalPath: f.folders.join(" / "), originalName: f.name })
        .onConflictDoNothing();
      // Sensitive files get only folder-path tags (classify still runs on the name, which is fine).
      const c = classify(f.name, f.folders);
      await applyTags(db, stored.id, c.tags);
      const collectionId = await ensureCollectionPath(db, [rootCollection, ...f.folders]);
      await addToCollection(db, collectionId, stored.id);
      touched.add(stored.id);
      if ((i + 1) % 25 === 0 || i + 1 === files.length) {
        console.log(`${label}  — stored ${stats.stored}, dup ${stats.duplicate}, failed ${stats.failed}`);
      }
    } catch (err) {
      stats.failed++;
      console.error(`FAILED ${label}: ${err instanceof Error ? err.message : err}`);
    }
  });

  const ids = [...touched];
  for (let i = 0; i < ids.length; i += 500) await refreshSearchText(db, ids.slice(i, i + 500));

  console.log(
    `\nDone in ${((Date.now() - t0) / 1000).toFixed(0)}s: ${stats.stored} new (${fmtBytes(stats.bytes)}), ` +
      `${stats.duplicate} duplicates merged, ${skipped.length} skipped, ${stats.failed} failed.\n` +
      `Next: npx tsx worker/extract.ts   (text + OCR)`,
  );
  await pg.end();
  if (stats.failed) process.exitCode = 1;
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
