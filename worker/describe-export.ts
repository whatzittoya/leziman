/**
 * Export library files as JSON batches for an agent to describe (see doc/PLAN-describe-import.md, Step 3).
 *
 *   npx tsx worker/describe-export.ts [--out .describe/batches] [--batch-size 20] [--all] [--limit N]
 *
 * Only non-restricted, indexed files; by default only those without a summary (--all exports every file).
 * Each item: { id, name, paths[], pageCount, existingTags[{name,category}], text }.
 * `text` = pages 1–2 in full + the first 600 chars of pages 3–6, whitespace collapsed, capped at 4,000 chars.
 * Also writes <out>/../people.json with every person tag, so names stay consistent across batches.
 * The output contains document text: keep .describe/ out of git.
 */
import "./env";
import { mkdir, readdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { sql } from "drizzle-orm";
import { arg, createDb, flag } from "./common";

const MAX_CHARS = 4000;
const squash = (t: string) => t.replace(/\s+/g, " ").trim();

async function main() {
  const out = arg("out", ".describe/batches")!;
  const size = Math.max(1, Number(arg("batch-size", "20")));
  const limit = Number(arg("limit", "0"));
  const onlyMissing = !flag("all");
  const { db, pool } = createDb(undefined, 2);

  const files = await db.execute<{
    id: string;
    name: string;
    page_count: number | null;
    paths: string[];
    tags: { name: string; category: string }[];
  }>(sql`
    SELECT f.id, f.name, f.page_count,
           (SELECT coalesce(json_agg(DISTINCT coalesce(src.original_path, '')), '[]') FROM file_sources src WHERE src.file_id = f.id) AS paths,
           (SELECT coalesce(json_agg(json_build_object('name', t.name, 'category', t.category) ORDER BY t.category, t.name), '[]')
              FROM file_tags ft JOIN tags t ON t.id = ft.tag_id WHERE ft.file_id = f.id AND ft.approved) AS tags
      FROM library_files f
     WHERE NOT f.restricted AND f.status = 'indexed' ${onlyMissing ? sql`AND f.summary IS NULL` : sql``}
     ORDER BY f.created_at, f.id
     ${limit ? sql`LIMIT ${limit}` : sql``}`);

  await mkdir(out, { recursive: true });
  for (const old of await readdir(out)) if (/^batch-\d+\.json$/.test(old)) await rm(path.join(out, old));

  const items = [];
  for (const f of files.rows) {
    const pages = await db.execute<{ page: number; text: string }>(sql`
      SELECT page, text FROM file_pages WHERE file_id = ${f.id} AND page <= 6 ORDER BY page`);
    let text = "";
    for (const p of pages.rows) {
      const t = squash(p.text);
      if (!t) continue;
      text += `${text ? "\n" : ""}[p.${p.page}] ${p.page <= 2 ? t : t.slice(0, 600)}`;
      if (text.length >= MAX_CHARS) break;
    }
    items.push({
      id: f.id,
      name: f.name,
      paths: f.paths,
      pageCount: f.page_count,
      existingTags: f.tags,
      text: text.slice(0, MAX_CHARS),
    });
  }

  let n = 0;
  for (let i = 0; i < items.length; i += size) {
    n++;
    await writeFile(path.join(out, `batch-${String(n).padStart(4, "0")}.json`), JSON.stringify(items.slice(i, i + size), null, 1));
  }

  const people = await db.execute<{ name: string; slug: string; aliases: string[]; files: number }>(sql`
    SELECT t.name, t.slug, t.aliases, count(ft.file_id)::int AS files
      FROM tags t LEFT JOIN file_tags ft ON ft.tag_id = t.id
     WHERE t.category = 'person' GROUP BY t.id ORDER BY t.name`);
  await writeFile(path.join(path.dirname(out), "people.json"), JSON.stringify(people.rows, null, 1));

  console.log(`${items.length} files in ${n} batches → ${out}; ${people.rows.length} people → ${path.join(path.dirname(out), "people.json")}`);
  await pool.end();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
