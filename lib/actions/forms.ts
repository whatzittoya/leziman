"use server";

import { and, asc, eq, ne } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { adminOnly, doc, docs, signedIn } from "./_shared";

type ColumnKind = "text" | "textarea" | "attachment" | "select";

// --- Forms ---------------------------------------------------------------------

export async function listForms() {
  await signedIn();
  const rows = await db.select().from(s.forms).orderBy(asc(s.forms.order), asc(s.forms.createdAt));
  return docs(rows);
}

export async function getForm({ id }: { id: string }) {
  await signedIn();
  const row = await db.query.forms.findFirst({ where: eq(s.forms.id, id) });
  return row ? doc(row) : null;
}

export async function getFormBySlug({ slug }: { slug: string }) {
  await signedIn();
  const row = await db.query.forms.findFirst({ where: eq(s.forms.slug, slug) });
  return row ? doc(row) : null;
}

export async function createForm(args: {
  name: string;
  slug: string;
  description?: string;
  areaLabel: string;
  sectionLabel: string;
  questionLabel: string;
  order?: number;
}) {
  await adminOnly();
  const existing = await db.query.forms.findFirst({ where: eq(s.forms.slug, args.slug) });
  if (existing) throw new Error(`Form slug "${args.slug}" already exists`);
  const count = await db.$count(s.forms);
  const [row] = await db
    .insert(s.forms)
    .values({ ...args, order: args.order ?? count })
    .returning({ id: s.forms.id });
  return row.id;
}

export async function updateForm({
  id,
  ...patch
}: {
  id: string;
  name?: string;
  slug?: string;
  description?: string;
  areaLabel?: string;
  sectionLabel?: string;
  questionLabel?: string;
  order?: number;
}) {
  await adminOnly();
  if (patch.slug) {
    const conflict = await db.query.forms.findFirst({
      where: and(eq(s.forms.slug, patch.slug), ne(s.forms.id, id)),
    });
    if (conflict) throw new Error(`Form slug "${patch.slug}" already in use`);
  }
  const clean = Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== undefined));
  if (Object.keys(clean).length) await db.update(s.forms).set(clean).where(eq(s.forms.id, id));
}

/** Cascades to columns, areas → sections → questions → submissions, and years (FK ON DELETE CASCADE). */
export async function deleteForm({ id }: { id: string }) {
  await adminOnly();
  await db.delete(s.forms).where(eq(s.forms.id, id));
}

// --- Columns ---------------------------------------------------------------------

export async function listColumns({ formId }: { formId: string }) {
  await signedIn();
  const rows = await db
    .select()
    .from(s.formColumns)
    .where(eq(s.formColumns.formId, formId))
    .orderBy(asc(s.formColumns.order));
  return docs(rows);
}

export async function upsertColumn(args: {
  id?: string;
  formId: string;
  name: string;
  key: string;
  kind: ColumnKind;
  options?: string;
  required: boolean;
  order?: number;
}) {
  await adminOnly();
  const { id, ...rest } = args;
  const siblings = await db.select().from(s.formColumns).where(eq(s.formColumns.formId, rest.formId));
  if (siblings.some((c) => c.key === rest.key && c.id !== id))
    throw new Error(`Column key "${rest.key}" already exists`);

  if (id) {
    const existing = siblings.find((c) => c.id === id);
    if (!existing) throw new Error("Column not found");
    await db
      .update(s.formColumns)
      .set({
        name: rest.name,
        key: rest.key,
        kind: rest.kind,
        options: rest.options ?? null,
        required: rest.required,
        order: rest.order ?? existing.order,
      })
      .where(eq(s.formColumns.id, id));
    return id;
  }
  const [row] = await db
    .insert(s.formColumns)
    .values({ ...rest, options: rest.options ?? null, order: rest.order ?? siblings.length })
    .returning({ id: s.formColumns.id });
  return row.id;
}

export async function deleteColumn({ id }: { id: string }) {
  await adminOnly();
  await db.delete(s.formColumns).where(eq(s.formColumns.id, id));
}

export async function reorderColumns({ formId, orderedIds }: { formId: string; orderedIds: string[] }) {
  await adminOnly();
  await db.transaction(async (tx) => {
    for (let i = 0; i < orderedIds.length; i++) {
      await tx
        .update(s.formColumns)
        .set({ order: i })
        .where(and(eq(s.formColumns.id, orderedIds[i]), eq(s.formColumns.formId, formId)));
    }
  });
}

export async function getFormWithColumns({ formId }: { formId: string }) {
  await signedIn();
  const form = await db.query.forms.findFirst({ where: eq(s.forms.id, formId) });
  if (!form) return null;
  const columns = await db
    .select()
    .from(s.formColumns)
    .where(eq(s.formColumns.formId, formId))
    .orderBy(asc(s.formColumns.order));
  return { form: doc(form), columns: docs(columns) };
}
