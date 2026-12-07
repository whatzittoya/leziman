"use server";

/** Data for the in-page search dialog (/lke). */
import { and, eq, inArray } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { actingUser, signedIn } from "./_shared";

export async function getAllSearchableData({ formId }: { formId?: string } = {}) {
  await signedIn();
  const q = db
    .select({
      areaId: s.areas.id,
      areaName: s.areas.name,
      areaKode: s.areas.kode,
      sectionId: s.sections.id,
      sectionName: s.sections.name,
      sectionKode: s.sections.kode,
      questionId: s.questions.id,
      questionPertanyaan: s.questions.pertanyaan,
      questionPenjelasan: s.questions.penjelasan,
      questionKode: s.questions.kode,
      formId: s.forms.id,
      formName: s.forms.name,
      formSlug: s.forms.slug,
    })
    .from(s.questions)
    .innerJoin(s.sections, eq(s.questions.sectionId, s.sections.id))
    .innerJoin(s.areas, eq(s.sections.areaId, s.areas.id))
    .innerJoin(s.forms, eq(s.areas.formId, s.forms.id));
  return formId ? q.where(eq(s.forms.id, formId)) : q;
}

export async function getAllSubmissionsForSearch({ year, userId }: { year: number; userId?: string }) {
  const { actingAs } = await actingUser(userId);
  const subs = await db
    .select({
      submissionId: s.submissions.id,
      questionId: s.questions.id,
      sectionId: s.sections.id,
      sectionName: s.sections.name,
      areaId: s.areas.id,
      areaName: s.areas.name,
      formId: s.areas.formId,
    })
    .from(s.submissions)
    .innerJoin(s.questions, eq(s.submissions.questionId, s.questions.id))
    .innerJoin(s.sections, eq(s.questions.sectionId, s.sections.id))
    .innerJoin(s.areas, eq(s.sections.areaId, s.areas.id))
    .where(and(eq(s.submissions.userId, actingAs), eq(s.submissions.year, year)));
  if (subs.length === 0) return [];

  const ids = subs.map((x) => x.submissionId);
  const [values, files] = await Promise.all([
    db.select().from(s.submissionValues).where(inArray(s.submissionValues.submissionId, ids)),
    db.select().from(s.submissionFiles).where(inArray(s.submissionFiles.submissionId, ids)),
  ]);

  return subs.map(({ submissionId, ...rest }) => {
    const valuesByColumn: Record<string, string> = {};
    for (const v of values) if (v.submissionId === submissionId) valuesByColumn[v.columnId] = v.value;
    return {
      ...rest,
      valuesByColumn,
      documents: files
        .filter((f) => f.submissionId === submissionId)
        .map((f) => ({ fileId: f.fileId, fileName: f.displayName, webViewLink: `/api/files/${f.fileId}` })),
    };
  });
}
