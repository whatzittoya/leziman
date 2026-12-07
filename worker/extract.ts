/**
 * Extract searchable text from queued library files.
 *
 *   npx tsx worker/extract.ts [--limit N] [--concurrency 2] [--retry] [--reverse] [--max-ocr-pages 40]
 *
 * Each file is claimed atomically (queued → extracting) before work starts, so several workers can
 * run at once; --reverse takes the newest files first, to overlap less with a worker already running.
 *
 * Requires poppler-utils + tesseract (with the `ind` language) and unzip; LibreOffice (soffice) is optional.
 * The extraction itself lives in lib/library/extract.ts (shared with in-app uploads).
 */
import "./env";
import { and, eq, inArray, sql } from "drizzle-orm";
import * as s from "@/db/schema";
import { downloadObject } from "@/lib/s3/core";
import { REQUIRED_TOOLS, extractFile, hasCmd } from "@/lib/library/extract";
import { arg, createDb, flag, pool } from "./common";

async function main() {
  const limit = Number(arg("limit", "0"));
  const concurrency = Number(arg("concurrency", "2"));
  const maxOcr = Number(arg("max-ocr-pages", "40"));
  const statuses: ("queued" | "error" | "extracting")[] = flag("retry") ? ["queued", "error", "extracting"] : ["queued"];
  for (const c of REQUIRED_TOOLS) {
    if (!(await hasCmd(c))) throw new Error(`${c} is not installed`);
  }

  const { db, pool: pg } = createDb(undefined, concurrency + 2);
  let q = db
    .select({ id: s.libraryFiles.id, s3Key: s.libraryFiles.s3Key, name: s.libraryFiles.name })
    .from(s.libraryFiles)
    .where(inArray(s.libraryFiles.status, statuses))
    .orderBy(flag("reverse") ? sql`${s.libraryFiles.createdAt} DESC` : s.libraryFiles.createdAt)
    .$dynamic();
  if (limit) q = q.limit(limit);
  const files = await q;
  console.log(`${files.length} files to extract (OCR up to ${maxOcr} pages each, ${concurrency} at a time)`);

  const stats = { native: 0, ocr: 0, none: 0, error: 0, pages: 0 };
  const t0 = Date.now();
  await pool(files, concurrency, async (f, i) => {
    try {
      const claimed = await db
        .update(s.libraryFiles)
        .set({ status: "extracting" })
        .where(and(eq(s.libraryFiles.id, f.id), inArray(s.libraryFiles.status, statuses)))
        .returning({ id: s.libraryFiles.id });
      if (!claimed.length) return; // another worker has it
      const r = await extractFile(db, f, downloadObject, { maxOcr });
      stats[r.source]++;
      stats.pages += r.pages;
      console.log(`[${i + 1}/${files.length}] ${r.source.padEnd(6)} ${String(r.pages).padStart(3)}p ${String(r.chars).padStart(7)}ch  ${f.name}`);
    } catch (err) {
      stats.error++;
      console.error(`[${i + 1}/${files.length}] ERROR  ${f.name}: ${err instanceof Error ? err.message : err}`);
    }
  });

  if (files.length) await db.execute(sql`REFRESH MATERIALIZED VIEW CONCURRENTLY search_words`);
  console.log(
    `\nDone in ${((Date.now() - t0) / 1000).toFixed(0)}s: ${stats.native} text, ${stats.ocr} OCR, ` +
      `${stats.none} no text, ${stats.error} errors; ${stats.pages} pages indexed.`,
  );
  await pg.end();
  if (stats.error) process.exitCode = 1;
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
