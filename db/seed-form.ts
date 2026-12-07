import { eq } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import * as s from "./schema";

type Db = NodePgDatabase<typeof s>;

/** Creates the starter "Default" form (columns, current year, one sample item). Idempotent. */
export async function seedDefaultForm(db: Db, opts: { withSampleItem?: boolean } = {}) {
  const existing = await db.query.forms.findFirst({ where: eq(s.forms.slug, "default") });
  if (existing) return { formId: existing.id, created: false };

  return db.transaction(async (tx) => {
    const [form] = await tx
      .insert(s.forms)
      .values({
        name: "Default",
        slug: "default",
        description: "Starter form. Edit columns and hierarchy in Admin → Forms.",
        areaLabel: "Area",
        sectionLabel: "Section",
        questionLabel: "Item",
        order: 0,
      })
      .returning();

    await tx.insert(s.formColumns).values([
      { formId: form.id, name: "Status", key: "status", kind: "select", options: "Open;In Progress;Closed", order: 0 },
      { formId: form.id, name: "Notes", key: "notes", kind: "textarea", order: 1 },
      { formId: form.id, name: "Files", key: "files", kind: "attachment", order: 2 },
    ]);
    await tx.insert(s.formYears).values({ formId: form.id, year: new Date().getFullYear(), isOpen: true });

    if (opts.withSampleItem !== false) {
      const [area] = await tx.insert(s.areas).values({ formId: form.id, name: "Sample Area", kode: 1 }).returning();
      const [section] = await tx
        .insert(s.sections)
        .values({ areaId: area.id, name: "Sample Section", score: 0, kode: "i" })
        .returning();
      await tx.insert(s.questions).values({
        sectionId: section.id,
        pertanyaan: "Sample item",
        penjelasan: "Replace this with your own indicator text.",
        kode: "a",
      });
    }
    return { formId: form.id, created: true };
  });
}
