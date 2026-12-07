"use server";

/** Year cycles, the form tree, and per-user submissions (values + linked library files). */
import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { actingUser, adminOnly, doc, docs, questionDoc, signedIn } from "./_shared";

export type FileLite = { fileId: string; fileName: string; webViewLink: string };
const fileLink = (fileId: string) => `/api/files/${fileId}`;

// --- Years (per form) -------------------------------------------------------------

export async function getOpenYears({ formId }: { formId: string }) {
  await signedIn();
  const rows = await db
    .select()
    .from(s.formYears)
    .where(and(eq(s.formYears.formId, formId), eq(s.formYears.isOpen, true)))
    .orderBy(desc(s.formYears.year));
  return docs(rows);
}

export async function getLatestOpenYear({ formId }: { formId: string }) {
  const open = await getOpenYears({ formId });
  return open[0] ?? null;
}

export async function getAllYears({ formId }: { formId?: string } = {}) {
  await signedIn();
  const q = db.select().from(s.formYears);
  const rows = await (formId ? q.where(eq(s.formYears.formId, formId)) : q).orderBy(desc(s.formYears.year));
  return docs(rows);
}

export async function createYear({ formId, year, isOpen }: { formId: string; year: number; isOpen: boolean }) {
  await adminOnly();
  const [row] = await db
    .insert(s.formYears)
    .values({ formId, year, isOpen })
    .onConflictDoUpdate({ target: [s.formYears.formId, s.formYears.year], set: { isOpen } })
    .returning({ id: s.formYears.id });
  return row.id;
}

export async function toggleYearStatus({ yearId, isOpen }: { yearId: string; isOpen: boolean }) {
  await adminOnly();
  await db.update(s.formYears).set({ isOpen }).where(eq(s.formYears.id, yearId));
}

export async function deleteYear({ yearId }: { yearId: string }) {
  await adminOnly();
  await db.delete(s.formYears).where(eq(s.formYears.id, yearId));
}

// --- Form tree ------------------------------------------------------------------

/** Form + ordered columns + areas → sections → questions (only this form's rows are read). */
export async function getFullFormData({ formId }: { formId: string; year?: number }) {
  await signedIn();
  const form = await db.query.forms.findFirst({ where: eq(s.forms.id, formId) });
  if (!form) return null;

  const [columns, areas] = await Promise.all([
    db.select().from(s.formColumns).where(eq(s.formColumns.formId, formId)).orderBy(asc(s.formColumns.order)),
    db.select().from(s.areas).where(eq(s.areas.formId, formId)).orderBy(asc(s.areas.kode)),
  ]);
  const areaIds = areas.map((a) => a.id);
  const sections = areaIds.length
    ? await db.select().from(s.sections).where(inArray(s.sections.areaId, areaIds)).orderBy(asc(s.sections.kode))
    : [];
  const sectionIds = sections.map((x) => x.id);
  const questions = sectionIds.length
    ? await db.select().from(s.questions).where(inArray(s.questions.sectionId, sectionIds)).orderBy(asc(s.questions.kode))
    : [];

  const byKode = (a: { kode: string }, b: { kode: string }) =>
    a.kode.localeCompare(b.kode, undefined, { numeric: true });

  return {
    form: doc(form),
    columns: docs(columns),
    areas: areas.map((area) => ({
      ...doc(area),
      sections: sections
        .filter((x) => x.areaId === area.id)
        .sort(byKode)
        .map((section) => ({
          ...doc(section),
          questions: questions.filter((q) => q.sectionId === section.id).sort(byKode).map(questionDoc),
        })),
    })),
  };
}

// --- Submissions ----------------------------------------------------------------

async function loadSubmissionDetails(submissionIds: string[]) {
  if (submissionIds.length === 0) return { values: [], files: [] };
  const [values, files] = await Promise.all([
    db.select().from(s.submissionValues).where(inArray(s.submissionValues.submissionId, submissionIds)),
    db
      .select({
        submissionId: s.submissionFiles.submissionId,
        columnId: s.submissionFiles.columnId,
        fileId: s.submissionFiles.fileId,
        fileName: s.submissionFiles.displayName,
      })
      .from(s.submissionFiles)
      .where(inArray(s.submissionFiles.submissionId, submissionIds))
      .orderBy(asc(s.submissionFiles.createdAt)),
  ]);
  return { values, files };
}

function shape(
  submissionId: string,
  details: Awaited<ReturnType<typeof loadSubmissionDetails>>,
) {
  const valuesByColumn: Record<string, string> = {};
  for (const v of details.values) if (v.submissionId === submissionId) valuesByColumn[v.columnId] = v.value;
  const filesByColumn: Record<string, FileLite[]> = {};
  const allFiles: FileLite[] = [];
  for (const f of details.files) {
    if (f.submissionId !== submissionId) continue;
    const lite = { fileId: f.fileId, fileName: f.fileName, webViewLink: fileLink(f.fileId) };
    (filesByColumn[f.columnId ?? "__unassigned__"] ??= []).push(lite);
    allFiles.push(lite);
  }
  return { valuesByColumn, filesByColumn, allFiles };
}

export async function getSubmission({ userId, questionId, year }: { userId?: string; questionId: string; year: number }) {
  const { actingAs } = await actingUser(userId);
  const sub = await db.query.submissions.findFirst({
    where: and(eq(s.submissions.userId, actingAs), eq(s.submissions.questionId, questionId), eq(s.submissions.year, year)),
  });
  if (!sub) return null;
  const { valuesByColumn, filesByColumn } = shape(sub.id, await loadSubmissionDetails([sub.id]));
  return { ...doc(sub), valuesByColumn, filesByColumn };
}

/** Map of questionId → this user's answer for the year. */
export async function getAllSubmissionsWithValues({ userId, year }: { userId?: string; year: number }) {
  const { actingAs } = await actingUser(userId);
  const subs = await db
    .select()
    .from(s.submissions)
    .where(and(eq(s.submissions.userId, actingAs), eq(s.submissions.year, year)));
  const details = await loadSubmissionDetails(subs.map((x) => x.id));
  const map: Record<
    string,
    {
      submissionId: string;
      jawaban: string;
      keterangan: string;
      valuesByColumn: Record<string, string>;
      filesByColumn: Record<string, FileLite[]>;
      allFiles: FileLite[];
    }
  > = {};
  for (const sub of subs) {
    map[sub.questionId] = { submissionId: sub.id, jawaban: "", keterangan: "", ...shape(sub.id, details) };
  }
  return map;
}

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

async function ensureSubmission(tx: Tx, userId: string, questionId: string, year: number) {
  const [row] = await tx
    .insert(s.submissions)
    .values({ userId, questionId, year })
    .onConflictDoUpdate({
      target: [s.submissions.userId, s.submissions.questionId, s.submissions.year],
      set: { updatedAt: new Date() },
    })
    .returning({ id: s.submissions.id });
  return row.id;
}

/** Saves column values and the set of linked files for one question (replaces both sets). */
export async function upsertSubmission(args: {
  userId?: string;
  questionId: string;
  year: number;
  values: { columnId: string; value: string }[];
  attachments: { columnId: string; fileId: string; fileName: string; webViewLink?: string; folderId?: string }[];
}) {
  const { actingAs } = await actingUser(args.userId);
  return db.transaction(async (tx) => {
    const submissionId = await ensureSubmission(tx, actingAs, args.questionId, args.year);

    await tx.delete(s.submissionValues).where(eq(s.submissionValues.submissionId, submissionId));
    const values = args.values.filter((v) => v.value !== "");
    if (values.length) {
      await tx.insert(s.submissionValues).values(values.map((v) => ({ submissionId, columnId: v.columnId, value: v.value })));
    }

    await tx.delete(s.submissionFiles).where(eq(s.submissionFiles.submissionId, submissionId));
    if (args.attachments.length) {
      await tx
        .insert(s.submissionFiles)
        .values(
          args.attachments.map((a) => ({
            submissionId,
            columnId: a.columnId,
            fileId: a.fileId,
            displayName: a.fileName,
          })),
        )
        .onConflictDoNothing();
    }
    return submissionId;
  });
}

/** Links existing library files to a question (no copy: the same stored file is reused). */
export async function linkFilesToQuestion(args: {
  userId?: string;
  targetQuestionId: string;
  targetColumnId?: string;
  year: number;
  files: { fileId: string; fileName: string }[];
}) {
  const { actingAs } = await actingUser(args.userId);
  const columnId = args.targetColumnId ?? (await firstAttachmentColumn(args.targetQuestionId));
  await db.transaction(async (tx) => {
    const submissionId = await ensureSubmission(tx, actingAs, args.targetQuestionId, args.year);
    if (args.files.length) {
      await tx
        .insert(s.submissionFiles)
        .values(args.files.map((f) => ({ submissionId, columnId, fileId: f.fileId, displayName: f.fileName })))
        .onConflictDoNothing();
    }
  });
  return { success: true };
}

/** Unlinks a file from one question. The file stays in the library. */
export async function removeAttachment(args: {
  userId?: string;
  questionId: string;
  year: number;
  columnId?: string;
  fileId: string;
}) {
  const { actingAs } = await actingUser(args.userId);
  const sub = await db.query.submissions.findFirst({
    where: and(
      eq(s.submissions.userId, actingAs),
      eq(s.submissions.questionId, args.questionId),
      eq(s.submissions.year, args.year),
    ),
  });
  if (!sub) return;
  await db
    .delete(s.submissionFiles)
    .where(
      and(
        eq(s.submissionFiles.submissionId, sub.id),
        eq(s.submissionFiles.fileId, args.fileId),
        ...(args.columnId ? [eq(s.submissionFiles.columnId, args.columnId)] : []),
      ),
    );
}

async function firstAttachmentColumn(questionId: string): Promise<string | null> {
  const [row] = await db
    .select({ id: s.formColumns.id })
    .from(s.questions)
    .innerJoin(s.sections, eq(s.questions.sectionId, s.sections.id))
    .innerJoin(s.areas, eq(s.sections.areaId, s.areas.id))
    .innerJoin(s.formColumns, eq(s.formColumns.formId, s.areas.formId))
    .where(and(eq(s.questions.id, questionId), eq(s.formColumns.kind, "attachment")))
    .orderBy(asc(s.formColumns.order))
    .limit(1);
  return row?.id ?? null;
}
