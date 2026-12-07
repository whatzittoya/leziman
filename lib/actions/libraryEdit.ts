"use server";

/**
 * Organizing the library: tags and collections. Any signed-in user may tag files and
 * file them into collections; renaming/deleting a collection is for its creator or an admin.
 * Deleting a collection never deletes files (only the links), and child collections go with it.
 */
import { and, eq, inArray, isNull } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { ensureTag, refreshSearchText } from "@/lib/library/organize";
import { slugify, type TagCategory } from "@/lib/library/rules";
import { signedIn } from "./_shared";

/** A problem the user can fix: returned as `{ error }` (Next.js hides thrown messages in production). */
class UserError extends Error {}
async function run<T>(f: () => Promise<T>): Promise<T | { error: string }> {
  try {
    return await f();
  } catch (e) {
    if (e instanceof UserError) return { error: e.message };
    throw e;
  }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CATEGORIES: TagCategory[] = ["doctype", "unit", "year", "person", "period", "topic", "custom"];

function ids(fileIds: string[]) {
  const clean = [...new Set(fileIds)].filter((id) => UUID.test(id));
  if (clean.length === 0) throw new UserError("No files selected");
  if (clean.length > 1000) throw new UserError("Select at most 1000 files at a time");
  return clean;
}

function cleanName(name: string, what: string) {
  const n = name.replace(/\s+/g, " ").trim();
  if (!n) throw new UserError(`${what} name is required`);
  if (n.length > 120) throw new UserError(`${what} name is too long`);
  return n;
}

async function _addTag({ fileIds, name, category }: { fileIds: string[]; name: string; category?: string }) {
  await signedIn();
  const files = ids(fileIds);
  const tagName = cleanName(name, "Tag");
  const slug = slugify(tagName);
  if (!slug) throw new UserError("Tag name needs letters or numbers");
  const existing = await db.query.tags.findFirst({ where: eq(s.tags.slug, slug) });
  const cat = (CATEGORIES as string[]).includes(category ?? "") ? (category as TagCategory) : /^20\d\d$/.test(slug) ? "year" : "custom";
  const tagId = existing?.id ?? (await ensureTag(db, { name: tagName, slug, category: cat }));
  await db
    .insert(s.fileTags)
    .values(files.map((fileId) => ({ fileId, tagId, source: "user" as const, approved: true })))
    .onConflictDoUpdate({ target: [s.fileTags.fileId, s.fileTags.tagId], set: { approved: true } });
  await refreshSearchText(db, files);
  return { slug, name: existing?.name ?? tagName, count: files.length };
}

async function _removeTag({ fileIds, slug }: { fileIds: string[]; slug: string }) {
  await signedIn();
  const files = ids(fileIds);
  const tag = await db.query.tags.findFirst({ where: eq(s.tags.slug, slug) });
  if (!tag) return { count: 0 };
  await db.delete(s.fileTags).where(and(eq(s.fileTags.tagId, tag.id), inArray(s.fileTags.fileId, files)));
  await refreshSearchText(db, files);
  return { count: files.length };
}

async function _createCollection({ name, parentId }: { name: string; parentId?: string | null }) {
  const user = await signedIn();
  const n = cleanName(name, "Folder");
  if (parentId && !UUID.test(parentId)) throw new UserError("Invalid parent");
  const dup = await db.query.collections.findFirst({
    where: and(eq(s.collections.name, n), parentId ? eq(s.collections.parentId, parentId) : isNull(s.collections.parentId)),
  });
  if (dup) throw new UserError(`A folder named "${n}" already exists here`);
  const [row] = await db
    .insert(s.collections)
    .values({ name: n, parentId: parentId || null, kind: "manual", createdBy: user.userId })
    .returning();
  return { id: row.id, name: row.name };
}

async function editableCollection(id: string) {
  const user = await signedIn();
  if (!UUID.test(id)) throw new UserError("Folder not found");
  const c = await db.query.collections.findFirst({ where: eq(s.collections.id, id) });
  if (!c) throw new UserError("Folder not found");
  if (user.role !== "admin" && c.createdBy !== user.userId) {
    throw new UserError("Only an admin or the person who created this folder can change it");
  }
  return c;
}

async function _renameCollection({ id, name }: { id: string; name: string }) {
  const c = await editableCollection(id);
  const n = cleanName(name, "Folder");
  const dup = await db.query.collections.findFirst({
    where: and(eq(s.collections.name, n), c.parentId ? eq(s.collections.parentId, c.parentId) : isNull(s.collections.parentId)),
  });
  if (dup && dup.id !== id) throw new UserError(`A folder named "${n}" already exists here`);
  await db.update(s.collections).set({ name: n }).where(eq(s.collections.id, id));
  return { id, name: n };
}

async function _deleteCollection({ id }: { id: string }) {
  await editableCollection(id);
  await db.delete(s.collections).where(eq(s.collections.id, id));
  return { ok: true };
}

async function _addToCollection({ collectionId, fileIds }: { collectionId: string; fileIds: string[] }) {
  const user = await signedIn();
  const files = ids(fileIds);
  if (!UUID.test(collectionId)) throw new UserError("Folder not found");
  const c = await db.query.collections.findFirst({ where: eq(s.collections.id, collectionId) });
  if (!c) throw new UserError("Folder not found");
  await db
    .insert(s.collectionItems)
    .values(files.map((fileId) => ({ collectionId, fileId, addedBy: user.userId })))
    .onConflictDoNothing();
  return { name: c.name, count: files.length };
}

async function _removeFromCollection({ collectionId, fileIds }: { collectionId: string; fileIds: string[] }) {
  await signedIn();
  const files = ids(fileIds);
  if (!UUID.test(collectionId)) throw new UserError("Folder not found");
  await db
    .delete(s.collectionItems)
    .where(and(eq(s.collectionItems.collectionId, collectionId), inArray(s.collectionItems.fileId, files)));
  return { count: files.length };
}

/** Edit a file's description. Saved as written by a user, so agent runs never overwrite it. */
async function _updateSummary({ id, summary }: { id: string; summary: string }) {
  const user = await signedIn();
  if (!UUID.test(id)) throw new UserError("File not found");
  const text = summary.replace(/\s+/g, " ").trim();
  if (text.length > 1000) throw new UserError("Description is too long (at most 1000 characters)");
  const file = await db.query.libraryFiles.findFirst({ where: eq(s.libraryFiles.id, id), columns: { restricted: true } });
  if (!file || (file.restricted && user.role !== "admin")) throw new UserError("File not found");
  await db
    .update(s.libraryFiles)
    .set({ summary: text || null, summarySource: text ? "user" : null, summaryBy: text ? user.userId : null, summarizedAt: text ? new Date() : null })
    .where(eq(s.libraryFiles.id, id));
  await refreshSearchText(db, [id]);
  return { id };
}

export async function updateSummary(args: Parameters<typeof _updateSummary>[0]) {
  return run(() => _updateSummary(args));
}
export async function addTag(args: Parameters<typeof _addTag>[0]) {
  return run(() => _addTag(args));
}
export async function removeTag(args: Parameters<typeof _removeTag>[0]) {
  return run(() => _removeTag(args));
}
export async function createCollection(args: Parameters<typeof _createCollection>[0]) {
  return run(() => _createCollection(args));
}
export async function renameCollection(args: Parameters<typeof _renameCollection>[0]) {
  return run(() => _renameCollection(args));
}
export async function deleteCollection(args: Parameters<typeof _deleteCollection>[0]) {
  return run(() => _deleteCollection(args));
}
export async function addToCollection(args: Parameters<typeof _addToCollection>[0]) {
  return run(() => _addToCollection(args));
}
export async function removeFromCollection(args: Parameters<typeof _removeFromCollection>[0]) {
  return run(() => _removeFromCollection(args));
}
