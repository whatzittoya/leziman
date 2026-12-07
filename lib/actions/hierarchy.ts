"use server";

/** Areas, sections and questions (the form hierarchy). */
import { asc, eq, inArray } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { adminOnly, doc, docs, questionDoc, signedIn } from "./_shared";

// --- Areas -----------------------------------------------------------------------

export async function listAreas({ formId }: { formId?: string } = {}) {
  await signedIn();
  const q = db.select().from(s.areas);
  const rows = await (formId ? q.where(eq(s.areas.formId, formId)) : q).orderBy(asc(s.areas.kode));
  return docs(rows);
}

export async function getArea({ id }: { id: string }) {
  await signedIn();
  const row = await db.query.areas.findFirst({ where: eq(s.areas.id, id) });
  return row ? doc(row) : null;
}

export async function createArea(args: { formId: string; name: string; kode: number }) {
  await adminOnly();
  const [row] = await db.insert(s.areas).values(args).returning({ id: s.areas.id });
  return row.id;
}

export async function updateArea({ id, name, kode }: { id: string; name: string; kode: number }) {
  await adminOnly();
  await db.update(s.areas).set({ name, kode }).where(eq(s.areas.id, id));
}

export async function deleteArea({ id }: { id: string }) {
  await adminOnly();
  await db.delete(s.areas).where(eq(s.areas.id, id)); // cascades
}

// --- Sections --------------------------------------------------------------------

export async function listSections({ areaId }: { areaId: string }) {
  await signedIn();
  const rows = await db.select().from(s.sections).where(eq(s.sections.areaId, areaId)).orderBy(asc(s.sections.kode));
  return docs(rows);
}

export async function getSection({ id }: { id: string }) {
  await signedIn();
  const row = await db.query.sections.findFirst({ where: eq(s.sections.id, id) });
  return row ? doc(row) : null;
}

export async function createSection(args: { areaId: string; name: string; score: number; kode: string }) {
  await adminOnly();
  const [row] = await db.insert(s.sections).values(args).returning({ id: s.sections.id });
  return row.id;
}

export async function updateSection({ id, ...patch }: { id: string; name: string; score: number; kode: string }) {
  await adminOnly();
  await db.update(s.sections).set(patch).where(eq(s.sections.id, id));
}

export async function deleteSection({ id }: { id: string }) {
  await adminOnly();
  await db.delete(s.sections).where(eq(s.sections.id, id)); // cascades to questions
}

// --- Questions -------------------------------------------------------------------

type QuestionInput = { pertanyaan: string; penjelasan: string; kode: string; pilihan_jawaban: string };
const toRow = ({ pilihan_jawaban, ...q }: QuestionInput) => ({ ...q, pilihanJawaban: pilihan_jawaban });

export async function listQuestions({ sectionId }: { sectionId: string }) {
  await signedIn();
  const rows = await db.select().from(s.questions).where(eq(s.questions.sectionId, sectionId)).orderBy(asc(s.questions.kode));
  return rows.map(questionDoc);
}

export async function listQuestionsBySections({ sectionIds }: { sectionIds: string[] }) {
  await signedIn();
  if (sectionIds.length === 0) return [];
  const rows = await db
    .select()
    .from(s.questions)
    .where(inArray(s.questions.sectionId, sectionIds))
    .orderBy(asc(s.questions.kode));
  return sectionIds.map((sectionId) => ({
    sectionId,
    questions: rows.filter((q) => q.sectionId === sectionId).map(questionDoc),
  }));
}

export async function getQuestion({ id }: { id: string }) {
  await signedIn();
  const row = await db.query.questions.findFirst({ where: eq(s.questions.id, id) });
  return row ? questionDoc(row) : null;
}

export async function createQuestion(args: QuestionInput & { sectionId: string }) {
  await adminOnly();
  const { sectionId, ...q } = args;
  const [row] = await db.insert(s.questions).values({ sectionId, ...toRow(q) }).returning({ id: s.questions.id });
  return row.id;
}

export async function updateQuestion({ id, ...q }: QuestionInput & { id: string }) {
  await adminOnly();
  await db.update(s.questions).set(toRow(q)).where(eq(s.questions.id, id));
}

export async function deleteQuestion({ id }: { id: string }) {
  await adminOnly();
  await db.delete(s.questions).where(eq(s.questions.id, id));
}

/** All questions with their section/area/form context, for pickers and search. */
export async function getAllQuestions({ formId }: { formId?: string } = {}) {
  await signedIn();
  const q = db
    .select({
      _id: s.questions.id,
      kode: s.questions.kode,
      pertanyaan: s.questions.pertanyaan,
      sectionId: s.sections.id,
      sectionName: s.sections.name,
      sectionKode: s.sections.kode,
      areaId: s.areas.id,
      areaName: s.areas.name,
      areaKode: s.areas.kode,
      formId: s.forms.id,
      formSlug: s.forms.slug,
      formName: s.forms.name,
    })
    .from(s.questions)
    .innerJoin(s.sections, eq(s.questions.sectionId, s.sections.id))
    .innerJoin(s.areas, eq(s.sections.areaId, s.areas.id))
    .innerJoin(s.forms, eq(s.areas.formId, s.forms.id));
  const rows = await (formId ? q.where(eq(s.forms.id, formId)) : q).orderBy(
    asc(s.areas.kode),
    asc(s.sections.kode),
    asc(s.questions.kode),
  );
  return rows.map((r) => ({
    ...r,
    fullKode: `${r.formSlug.toUpperCase()}.${r.areaKode}.${r.sectionKode}.${r.kode}`,
  }));
}
