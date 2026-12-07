/**
 * Write agent-written descriptions and tags into the library (see doc/PLAN-describe-import.md, Step 3).
 *
 *   npx tsx worker/describe-apply.ts .describe/results/batch-0001.json [...more] [--by "claude-code session"] [--dry-run]
 *
 * Each result: { id, summary, docType?, docNumber?, docDate?, year?, persons?[{name, role?, alias?}],
 *                units?[], topics?[], confidence? }
 * - Every entry is validated first; invalid ones are reported and skipped.
 * - Never overwrites a summary a user wrote (summary_source = 'user'); never removes existing tags.
 * - Tags are linked with source 'agent', the given confidence, approved = true.
 */
import "./env";
import { readFile } from "node:fs/promises";
import { and, eq, sql } from "drizzle-orm";
import * as s from "@/db/schema";
import { ensureTag, refreshSearchText } from "@/lib/library/organize";
import { slugify, type TagCategory } from "@/lib/library/rules";
import { arg, createDb, flag } from "./common";

type Person = { name: string; role?: string; alias?: string };
type Result = {
  id: string;
  summary: string;
  docType?: string | null;
  docNumber?: string | null;
  docDate?: string | null;
  year?: number | null;
  persons?: Person[];
  units?: string[];
  topics?: string[];
  confidence?: number;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const clean = (t: unknown) => (typeof t === "string" ? t.replace(/\s+/g, " ").trim() : "");
/** NIP (18 digits), NIK (16), phone numbers: never stored. */
const SENSITIVE_NUMBER = /\b\d{15,18}\b|(\+62|\b08)\d{8,11}\b/;

function validate(r: Result): string | null {
  if (!r || typeof r !== "object") return "not an object";
  if (!UUID.test(r.id ?? "")) return "bad id";
  const sum = clean(r.summary);
  if (sum.length < 20 || sum.length > 400) return `summary has ${sum.length} characters (20–400)`;
  if (SENSITIVE_NUMBER.test(sum)) return "summary contains an ID or phone number";
  const persons = r.persons ?? [];
  if (!Array.isArray(persons) || persons.length > 30) return "persons must be an array of at most 30";
  for (const p of persons) {
    if (!clean(p?.name)) return "person without a name";
    if (/\d/.test(p.name) || (p.alias && /\d/.test(p.alias))) return `person name has digits: ${p.name}`;
    if (clean(p.name).length > 80) return `person name too long: ${p.name}`;
  }
  if (r.docDate && !/^\d{4}-\d{2}-\d{2}$/.test(r.docDate)) return `bad docDate ${r.docDate}`;
  if (r.docDate && Number.isNaN(new Date(r.docDate).getTime())) return `bad docDate ${r.docDate}`;
  if (r.year != null && !(Number.isInteger(r.year) && r.year >= 1990 && r.year <= 2100)) return `bad year ${r.year}`;
  if (r.docNumber && (clean(r.docNumber).length > 120 || SENSITIVE_NUMBER.test(r.docNumber))) return "bad docNumber";
  return null;
}

/** Title-case a name and strip leftover academic titles the agent may have missed. */
function personName(raw: string) {
  const stripped = clean(raw)
    .replace(/\b(prof|dr|drs|dra|hj|h|ir|ns|apt)\.\s*/gi, "")
    .split(",")[0]
    .trim();
  return stripped
    .toLowerCase()
    .replace(/(^|[\s'-])(\p{L})/gu, (_, sep: string, c: string) => sep + c.toUpperCase());
}

async function main() {
  const files = process.argv.slice(2).filter((a, i, all) => !a.startsWith("--") && all[i - 1] !== "--by");
  if (!files.length) {
    console.error("Usage: npx tsx worker/describe-apply.ts <results.json> [...] [--by name] [--dry-run]");
    process.exit(1);
  }
  const by = arg("by", "claude-code session")!;
  const dryRun = flag("dry-run");
  const { db, pool } = createDb(undefined, 3);

  const stats = { described: 0, keptUser: 0, invalid: 0, newPeople: 0, aliases: 0, tagLinks: 0 };
  const touched: string[] = [];
  const peopleBefore = Number(
    (await db.execute<{ n: number }>(sql`SELECT count(*)::int AS n FROM tags WHERE category = 'person'`)).rows[0].n,
  );

  for (const path of files) {
    const results = JSON.parse(await readFile(path, "utf8")) as Result[];
    if (!Array.isArray(results)) throw new Error(`${path}: expected an array`);
    for (const r of results) {
      const problem = validate(r);
      const file = !problem ? await db.query.libraryFiles.findFirst({ where: eq(s.libraryFiles.id, r.id) }) : null;
      const why = problem ?? (!file ? "file not found" : file.restricted ? "file is restricted" : null);
      if (why) {
        stats.invalid++;
        console.error(`SKIP ${r?.id ?? "?"}: ${why}`);
        continue;
      }
      if (dryRun || !file) continue;

      const conf = typeof r.confidence === "number" ? Math.min(Math.max(r.confidence, 0), 1) : null;
      if (file.summarySource === "user") {
        stats.keptUser++;
      } else {
        await db
          .update(s.libraryFiles)
          .set({
            summary: clean(r.summary),
            summarySource: "agent",
            summaryBy: by,
            summarizedAt: new Date(),
            docNumber: clean(r.docNumber) || file.docNumber,
            docDate: r.docDate || file.docDate,
            year: file.year ?? r.year ?? null,
            docType: file.docType ?? (clean(r.docType) || null),
          })
          .where(eq(s.libraryFiles.id, r.id));
        stats.described++;
      }

      const link = async (name: string, category: TagCategory) => {
        const n = clean(name);
        const slug = slugify(n);
        if (!slug) return null;
        const tagId = await ensureTag(db, { name: n, slug, category });
        const res = await db
          .insert(s.fileTags)
          .values({ fileId: r.id, tagId, source: "agent", confidence: conf, approved: true })
          .onConflictDoNothing()
          .returning({ tagId: s.fileTags.tagId });
        stats.tagLinks += res.length;
        return tagId;
      };

      if (r.docType) await link(r.docType, "doctype");
      for (const u of r.units ?? []) await link(u, "unit");
      for (const t of r.topics ?? []) await link(t, "topic");
      for (const p of r.persons ?? []) {
        const name = personName(p.name);
        const tagId = await link(name, "person");
        const alias = clean(p.alias);
        if (tagId && alias && alias.toLowerCase() !== name.toLowerCase()) {
          const res = await db
            .update(s.tags)
            .set({ aliases: sql`array_append(${s.tags.aliases}, ${alias})` })
            .where(and(eq(s.tags.id, tagId), sql`NOT (${alias} = ANY(${s.tags.aliases}))`))
            .returning({ id: s.tags.id });
          stats.aliases += res.length;
        }
      }
      touched.push(r.id);
    }
  }

  if (touched.length) await refreshSearchText(db, touched);
  const peopleAfter = Number(
    (await db.execute<{ n: number }>(sql`SELECT count(*)::int AS n FROM tags WHERE category = 'person'`)).rows[0].n,
  );
  stats.newPeople = peopleAfter - peopleBefore;
  console.log(
    `${dryRun ? "[dry run] " : ""}${stats.described} described, ${stats.keptUser} kept (user-written), ${stats.invalid} invalid; ` +
      `${stats.tagLinks} tag links, ${stats.newPeople} new people (${peopleAfter} total), ${stats.aliases} aliases added.`,
  );
  await pool.end();
  if (stats.invalid) process.exitCode = 1;
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
