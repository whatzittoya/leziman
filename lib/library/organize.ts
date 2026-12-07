/** Node-safe helpers that file a library file into tags and collections. Used by workers and server actions. */
import { and, eq, isNull, sql } from "drizzle-orm";
import type { Database } from "@/db/node";
import * as s from "@/db/schema";
import type { TagHit } from "./rules";

const tagCache = new Map<string, string>();
const collectionCache = new Map<string, string>();

export async function ensureTag(db: Database, hit: Pick<TagHit, "name" | "slug" | "category">): Promise<string> {
  const cached = tagCache.get(hit.slug);
  if (cached) return cached;
  await db.insert(s.tags).values({ name: hit.name, slug: hit.slug, category: hit.category }).onConflictDoNothing();
  const row = await db.query.tags.findFirst({ where: eq(s.tags.slug, hit.slug) });
  if (!row) throw new Error(`tag ${hit.slug} missing`);
  tagCache.set(hit.slug, row.id);
  return row.id;
}

export async function applyTags(db: Database, fileId: string, hits: TagHit[]) {
  for (const hit of hits) {
    const tagId = await ensureTag(db, hit);
    await db
      .insert(s.fileTags)
      .values({ fileId, tagId, source: hit.source, approved: true })
      .onConflictDoNothing();
  }
}

/** Find-or-create nested collections for a folder path; returns the leaf collection id. */
export async function ensureCollectionPath(db: Database, parts: string[]): Promise<string> {
  let parentId: string | null = null;
  let key = "";
  for (const raw of parts) {
    const name = raw.trim() || "(untitled)";
    key += `/${name}`;
    const cached = collectionCache.get(key);
    if (cached) {
      parentId = cached;
      continue;
    }
    const where = and(
      eq(s.collections.name, name),
      parentId ? eq(s.collections.parentId, parentId) : isNull(s.collections.parentId),
    );
    let row = await db.query.collections.findFirst({ where });
    if (!row) {
      await db.insert(s.collections).values({ name, parentId, kind: "manual" }).onConflictDoNothing();
      row = await db.query.collections.findFirst({ where });
    }
    if (!row) throw new Error(`collection ${key} missing`);
    collectionCache.set(key, row.id);
    parentId = row.id;
  }
  if (!parentId) throw new Error("empty collection path");
  return parentId;
}

export async function addToCollection(db: Database, collectionId: string, fileId: string, addedBy?: string | null) {
  await db.insert(s.collectionItems).values({ collectionId, fileId, addedBy: addedBy ?? null }).onConflictDoNothing();
}

/** Rebuild the denormalised search text: name, title, summary, doc number, every source path, tag names + aliases. */
export async function refreshSearchText(db: Database, fileIds: string[]) {
  if (fileIds.length === 0) return;
  await db.execute(sql`
    UPDATE library_files f SET search_text = concat_ws(' ',
      f.name, f.title, f.summary, f.doc_number,
      (SELECT string_agg(coalesce(src.original_path, '') || ' ' || src.original_name, ' ')
         FROM file_sources src WHERE src.file_id = f.id),
      (SELECT string_agg(t.name || ' ' || array_to_string(t.aliases, ' '), ' ')
         FROM file_tags ft JOIN tags t ON t.id = ft.tag_id
        WHERE ft.file_id = f.id AND ft.approved))
    WHERE f.id IN (${sql.join(fileIds.map((id) => sql`${id}::uuid`), sql`, `)})`);
}

export async function fileIdsWithoutSearchText(db: Database) {
  const rows = await db.select({ id: s.libraryFiles.id }).from(s.libraryFiles).where(eq(s.libraryFiles.searchText, ""));
  return rows.map((r) => r.id);
}

