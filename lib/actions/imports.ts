"use server";

/** CSV imports: indicators (hierarchy) and per-user answers. */
import { and, eq } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { adminOnly } from "./_shared";

/**
 * Import indicators into a form. Comma-delimited, first row is a header:
 * kode_area, area_name, kode_section, section_name, score, kode_question, pertanyaan, penjelasan, pilihan_jawaban
 */
export async function importFromCSV({ formId, data }: { formId: string; data: string[] }) {
  await adminOnly();
  return db.transaction(async (tx) => {
    const areaCache = new Map<string, string>();
    const sectionCache = new Map<string, string>();
    let questionsCreated = 0;
    let totalQuestions = 0;

    for (const row of data.slice(1)) {
      const [kodeArea, area, kodeSection, section, bobot, kodeQuestion, pertanyaan, penjelasan, pilihan] = row.split(",");
      if (!area || !section || !pertanyaan) continue;
      totalQuestions++;
      const areaKode = parseInt(kodeArea) || 1;
      const areaName = area.trim();

      const areaKey = `${areaName}|${areaKode}`;
      let areaId = areaCache.get(areaKey);
      if (!areaId) {
        const existing = await tx.query.areas.findFirst({
          where: and(eq(s.areas.formId, formId), eq(s.areas.kode, areaKode), eq(s.areas.name, areaName)),
        });
        areaId =
          existing?.id ??
          (await tx.insert(s.areas).values({ formId, name: areaName, kode: areaKode }).returning({ id: s.areas.id }))[0].id;
        areaCache.set(areaKey, areaId);
      }

      const sectionName = section.trim();
      const sectionKey = `${areaId}|${sectionName}`;
      let sectionId = sectionCache.get(sectionKey);
      if (!sectionId) {
        const existing = await tx.query.sections.findFirst({
          where: and(eq(s.sections.areaId, areaId), eq(s.sections.name, sectionName)),
        });
        sectionId =
          existing?.id ??
          (
            await tx
              .insert(s.sections)
              .values({ areaId, name: sectionName, score: parseFloat(bobot) || 0, kode: kodeSection?.trim() || "" })
              .returning({ id: s.sections.id })
          )[0].id;
        sectionCache.set(sectionKey, sectionId);
      }

      await tx.insert(s.questions).values({
        sectionId,
        pertanyaan: pertanyaan.trim(),
        penjelasan: penjelasan?.trim() ?? "",
        kode: kodeQuestion?.trim() ?? "",
        pilihanJawaban: pilihan?.trim() ?? "",
      });
      questionsCreated++;
    }
    return {
      areasCreated: areaCache.size,
      sectionsCreated: sectionCache.size,
      questionsCreated,
      totalQuestions,
    };
  });
}

/** Semicolon-separated CSV; quoted fields may contain newlines. */
function parseCSV(data: string[]): string[][] {
  const text = data.join("\n");
  const rows: string[][] = [];
  let fields: string[] = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    const next = text[i + 1] ?? "";
    if (c === '"') {
      if (inQuotes && next === '"') {
        cur += '"';
        i++;
      } else inQuotes = !inQuotes;
      continue;
    }
    if (!inQuotes && c === ";") {
      fields.push(cur);
      cur = "";
      continue;
    }
    if (!inQuotes && (c === "\n" || c === "\r")) {
      if (cur !== "" || fields.length > 0) {
        fields.push(cur);
        rows.push(fields.map((f) => f.trim()));
      }
      fields = [];
      cur = "";
      if (c === "\r" && next === "\n") i++;
      continue;
    }
    cur += c;
  }
  if (cur !== "" || fields.length > 0) {
    fields.push(cur);
    rows.push(fields.map((f) => f.trim()));
  }
  return rows;
}

/**
 * Import answers for one user. Header: `year;kode_area;kode_section;kode_question;<columnKey>;...`
 * Column keys must match `form_columns.key`; attachment columns are ignored.
 */
export async function importSubmissionsCSV({ formId, userId, data }: { formId: string; userId: string; data: string[] }) {
  await adminOnly();
  const parsed = parseCSV(data);
  if (parsed.length < 2) return { updated: 0, created: 0, skipped: 0, totalRows: 0, errors: ["Empty CSV"] };
  const [header, ...rows] = parsed;

  const columns = await db.select().from(s.formColumns).where(eq(s.formColumns.formId, formId));
  const keyed = new Map(columns.map((c) => [c.key, c]));
  const headerCols: { idx: number; columnId: string }[] = [];
  for (let i = 4; i < header.length; i++) {
    const col = keyed.get(header[i]?.trim());
    if (col && col.kind !== "attachment") headerCols.push({ idx: i, columnId: col.id });
  }

  // kode lookup: "<areaKode>|<sectionKode>|<questionKode>" → questionId
  const tree = await db
    .select({ qid: s.questions.id, qk: s.questions.kode, sk: s.sections.kode, ak: s.areas.kode })
    .from(s.questions)
    .innerJoin(s.sections, eq(s.questions.sectionId, s.sections.id))
    .innerJoin(s.areas, eq(s.sections.areaId, s.areas.id))
    .where(eq(s.areas.formId, formId));
  const lookup = new Map(tree.map((t) => [`${t.ak}|${t.sk.toLowerCase()}|${t.qk.toLowerCase()}`, t.qid]));

  let updated = 0;
  let created = 0;
  let skipped = 0;
  const errors: string[] = [];

  await db.transaction(async (tx) => {
    for (let r = 0; r < rows.length; r++) {
      const row = rows[r];
      const year = parseInt(row[0]);
      const areaKode = parseInt(row[1]);
      const questionId = lookup.get(`${areaKode}|${row[2]?.toLowerCase()}|${row[3]?.toLowerCase()}`);
      if (!year || isNaN(areaKode) || !questionId) {
        skipped++;
        errors.push(`Row ${r + 2}: no item ${row[1]}.${row[2]}.${row[3]} in this form`);
        continue;
      }
      const existing = await tx.query.submissions.findFirst({
        where: and(eq(s.submissions.userId, userId), eq(s.submissions.questionId, questionId), eq(s.submissions.year, year)),
      });
      let submissionId = existing?.id;
      if (submissionId) {
        updated++;
        await tx.update(s.submissions).set({ updatedAt: new Date() }).where(eq(s.submissions.id, submissionId));
      } else {
        created++;
        submissionId = (
          await tx.insert(s.submissions).values({ userId, questionId, year }).returning({ id: s.submissions.id })
        )[0].id;
      }
      for (const { idx, columnId } of headerCols) {
        const value = row[idx]?.trim() ?? "";
        const where = and(eq(s.submissionValues.submissionId, submissionId), eq(s.submissionValues.columnId, columnId));
        if (value === "") {
          await tx.delete(s.submissionValues).where(where);
        } else {
          await tx
            .insert(s.submissionValues)
            .values({ submissionId, columnId, value })
            .onConflictDoUpdate({
              target: [s.submissionValues.submissionId, s.submissionValues.columnId],
              set: { value, updatedAt: new Date() },
            });
        }
      }
    }
  });

  return { updated, created, skipped, totalRows: rows.length, errors: errors.slice(0, 50) };
}
