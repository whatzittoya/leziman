"use server";

import { db, schema as s } from "@/db";
import { seedDefaultForm as seed } from "@/db/seed-form";
import { adminOnly } from "./_shared";

export async function seedDefaultForm() {
  await adminOnly();
  return seed(db);
}

/** Deletes every form (and with it all hierarchy, years, answers and links), then re-seeds the Default form. Users and library files stay. */
export async function resetToDefault({ confirm }: { confirm: "YES" }) {
  await adminOnly();
  if (confirm !== "YES") throw new Error("Reset requires confirm=YES");
  await db.delete(s.forms);
  const { formId } = await seed(db, { withSampleItem: false });
  return { formId, year: new Date().getFullYear() };
}
