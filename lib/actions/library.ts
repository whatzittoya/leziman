"use server";

/** Library files: stored once (content-addressed), reused by any number of questions. */
import { createHash } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { blobExists, putBlob } from "@/lib/storage";
import { searchLibrary as runSearch, type LibrarySearchInput } from "@/lib/library/search";
import { addToCollection, applyTags, refreshSearchText } from "@/lib/library/organize";
import { classify } from "@/lib/library/rules";
import { queueExtraction } from "@/lib/library/extractQueue";
import { linkFilesToQuestion } from "./lke";
import { doc, signedIn } from "./_shared";

const MAX_BYTES = 50 * 1024 * 1024;
const ALLOWED: Record<string, string> = {
  "application/pdf": "pdf",
  "application/msword": "doc",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
  "application/vnd.ms-excel": "xls",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "xlsx",
  "image/jpeg": "jpg",
  "image/png": "png",
  "application/vnd.ms-powerpoint": "ppt",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation": "pptx",
};

/** Subquery of file ids the viewer may see (admins: all; others: not restricted). */
const visibleFiles = (admin: boolean) =>
  admin ? sql`SELECT id FROM library_files` : sql`SELECT id FROM library_files WHERE NOT restricted`;

const blobPath = (sha: string, ext: string) => `blobs/${sha.slice(0, 2)}/${sha}.${ext}`;

/**
 * Upload a file into the library (dedup by SHA-256) and, when `questionId`
 * and `year` are given, attach it to the user's answer for that question.
 * FormData fields: file, filename?, questionId?, year?, columnId?, collectionId?
 * New files get rule-based tags and their text is extracted in the background.
 */
export async function uploadToLibrary(form: FormData) {
  const user = await signedIn();
  const entry = form.get("file");
  if (!entry || typeof entry === "string") {
    console.error("uploadToLibrary: no file; fields =", [...form.keys()]);
    throw new Error("No file received");
  }
  const file = entry as File;
  const ext = ALLOWED[file.type];
  if (!ext) throw new Error("Only PDF, Word, Excel, PowerPoint, JPG and PNG files are allowed");
  if (file.size > MAX_BYTES) throw new Error("File size must be less than 50 MB");

  const displayName = String(form.get("filename") || file.name).trim() || file.name;
  const buf = Buffer.from(await file.arrayBuffer());
  const sha256 = createHash("sha256").update(buf).digest("hex");

  let stored = await db.query.libraryFiles.findFirst({ where: eq(s.libraryFiles.sha256, sha256) });
  const duplicate = !!stored;
  if (!stored) {
    const key = blobPath(sha256, ext);
    if (!(await blobExists(key))) await putBlob(key, buf, file.type);
    [stored] = await db
      .insert(s.libraryFiles)
      .values({
        sha256,
        s3Key: key,
        name: displayName,
        mime: file.type,
        size: file.size,
        status: "queued",
        createdBy: user.userId,
      })
      .onConflictDoNothing({ target: s.libraryFiles.sha256 })
      .returning();
    stored ??= await db.query.libraryFiles.findFirst({ where: eq(s.libraryFiles.sha256, sha256) });
  }
  if (!stored) throw new Error("Failed to store file");

  await db.insert(s.fileSources).values({ fileId: stored.id, originalName: file.name, originalPath: "upload" });
  await applyTags(db, stored.id, classify(displayName, []).tags);
  const collectionId = form.get("collectionId");
  if (typeof collectionId === "string" && /^[0-9a-f-]{36}$/i.test(collectionId)) {
    await addToCollection(db, collectionId, stored.id, user.userId);
  }
  await refreshSearchText(db, [stored.id]);
  if (!duplicate) queueExtraction([stored.id]);

  const questionId = form.get("questionId");
  const year = Number(form.get("year"));
  if (typeof questionId === "string" && questionId && year) {
    const columnId = form.get("columnId");
    await linkFilesToQuestion({
      targetQuestionId: questionId,
      targetColumnId: typeof columnId === "string" && columnId ? columnId : undefined,
      year,
      files: [{ fileId: stored.id, fileName: displayName }],
    });
  }

  return {
    fileId: stored.id,
    fileName: displayName,
    webViewLink: `/api/files/${stored.id}`,
    duplicate,
  };
}

/** Fuzzy search over names, Drive paths, tags and extracted text. Query syntax in lib/library/search.ts. */
export async function searchLibrary(args: LibrarySearchInput) {
  const user = await signedIn();
  const { hits, words, terms } = await runSearch(db, { ...args, viewerIsAdmin: user.role === "admin" });
  return { words, terms, hits: hits.map((h) => ({ ...h, url: `/api/files/${h.id}` })) };
}

/** Tag counts and the collection tree for the library sidebar / facet chips. */
export async function libraryFacets() {
  const user = await signedIn();
  const visible = visibleFiles(user.role === "admin");
  const tags = await db.execute<{ slug: string; name: string; category: string; files: number }>(sql`
    SELECT t.slug, t.name, t.category, count(ft.file_id)::int AS files
      FROM tags t JOIN file_tags ft ON ft.tag_id = t.id AND ft.approved
     WHERE ft.file_id IN (${visible})
     GROUP BY t.id ORDER BY t.category, files DESC, t.name`);
  // `files` = distinct files in the collection and everything below it (a file filed twice counts once).
  const collections = await db.execute<{
    id: string;
    name: string;
    parentId: string | null;
    createdBy: string | null;
    files: number;
  }>(sql`
    WITH RECURSIVE tree AS (
      SELECT id AS root, id FROM collections
      UNION ALL SELECT tree.root, c.id FROM tree JOIN collections c ON c.parent_id = tree.id)
    SELECT c.id, c.name, c.parent_id AS "parentId", c.created_by AS "createdBy",
           (SELECT count(DISTINCT ci.file_id) FROM tree JOIN collection_items ci ON ci.collection_id = tree.id
             WHERE tree.root = c.id AND ci.file_id IN (${visible}))::int AS files
      FROM collections c ORDER BY c.name`);
  const status = await db.execute<{ status: string; files: number }>(sql`
    SELECT status, count(*)::int AS files FROM library_files WHERE id IN (${visible}) GROUP BY status`);
  return { tags: tags.rows, collections: collections.rows, status: status.rows };
}

/** Everything the preview pane shows about one library file. */
export async function getLibraryFile({ id }: { id: string }) {
  const user = await signedIn();
  const file = await db.query.libraryFiles.findFirst({ where: eq(s.libraryFiles.id, id) });
  if (!file || (file.restricted && user.role !== "admin")) return null;
  const tags = await db.execute<{ slug: string; name: string; category: string; source: string }>(sql`
    SELECT t.slug, t.name, t.category, ft.source FROM file_tags ft JOIN tags t ON t.id = ft.tag_id
     WHERE ft.file_id = ${id} AND ft.approved ORDER BY t.category, t.name`);
  const sources = await db.execute<{ path: string | null; name: string; importedAt: Date }>(sql`
    SELECT original_path AS path, original_name AS name, imported_at AS "importedAt"
      FROM file_sources WHERE file_id = ${id} ORDER BY original_path`);
  const collections = await db.execute<{ id: string; path: string }>(sql`
    WITH RECURSIVE up AS (
      SELECT ci.collection_id AS leaf, c.id, c.name, c.parent_id, 0 AS depth
        FROM collection_items ci JOIN collections c ON c.id = ci.collection_id WHERE ci.file_id = ${id}
      UNION ALL
      SELECT up.leaf, c.id, c.name, c.parent_id, up.depth + 1 FROM up JOIN collections c ON c.id = up.parent_id)
    SELECT leaf AS id, string_agg(name, ' / ' ORDER BY depth DESC) AS path FROM up GROUP BY leaf ORDER BY path`);
  const usedIn = await db.execute<{ n: number }>(sql`
    SELECT count(DISTINCT submission_id)::int AS n FROM submission_files WHERE file_id = ${id}`);
  const rest = Object.fromEntries(
    Object.entries(file).filter(([k]) => k !== "searchText" && k !== "searchNorm"),
  ) as Omit<typeof file, "searchText" | "searchNorm">;
  return {
    ...doc(rest),
    url: `/api/files/${id}`,
    tags: tags.rows,
    sources: sources.rows.map((r) => ({ ...r, importedAt: new Date(r.importedAt).getTime() })),
    collections: collections.rows,
    usedInAnswers: usedIn.rows[0]?.n ?? 0,
  };
}

/** Extracted text of one page (for the Text tab and non-PDF files). */
export async function getLibraryPage({ id, page }: { id: string; page: number }) {
  const user = await signedIn();
  if (user.role !== "admin") {
    const f = await db.query.libraryFiles.findFirst({ where: eq(s.libraryFiles.id, id), columns: { restricted: true } });
    if (!f || f.restricted) return null;
  }
  const row = await db.query.filePages.findFirst({
    where: (p, { and, eq: e }) => and(e(p.fileId, id), e(p.page, page)),
  });
  return row ? { page: row.page, text: row.text, ocr: row.ocr } : null;
}

/** Numbers for the library overview dashboard. */
export async function libraryOverview() {
  const user = await signedIn();
  // Non-admins never count or see restricted files.
  const lf = user.role === "admin" ? sql`library_files` : sql`(SELECT * FROM library_files WHERE NOT restricted)`;
  const visible = visibleFiles(user.role === "admin");
  const one = async <T,>(q: ReturnType<typeof sql>) => (await db.execute<T & Record<string, unknown>>(q)).rows;
  const [totals] = await one<{
    files: number; bytes: number; pages: number; sources: number; ocrFiles: number;
    collections: number; tags: number; untagged: number; noDoctype: number;
  }>(sql`
    SELECT (SELECT count(*) FROM ${lf})::int AS files,
           (SELECT coalesce(sum(size), 0) FROM ${lf})::float8 AS bytes,
           (SELECT count(*) FROM file_pages WHERE file_id IN (${visible}))::int AS pages,
           (SELECT count(*) FROM file_sources WHERE file_id IN (${visible}))::int AS sources,
           (SELECT count(*) FROM ${lf} WHERE text_source = 'ocr')::int AS "ocrFiles",
           (SELECT count(*) FROM collections)::int AS collections,
           (SELECT count(DISTINCT tag_id) FROM file_tags WHERE approved AND file_id IN (${visible}))::int AS tags,
           (SELECT count(*) FROM ${lf} f WHERE NOT EXISTS
              (SELECT 1 FROM file_tags ft WHERE ft.file_id = f.id AND ft.approved))::int AS untagged,
           (SELECT count(*) FROM ${lf} f WHERE NOT EXISTS
              (SELECT 1 FROM file_tags ft JOIN tags t ON t.id = ft.tag_id
                WHERE ft.file_id = f.id AND ft.approved AND t.category = 'doctype'))::int AS "noDoctype"`);
  const byCategory = (cat: string) =>
    one<{ slug: string; name: string; files: number }>(sql`
      SELECT t.slug, t.name, count(*)::int AS files FROM tags t JOIN file_tags ft ON ft.tag_id = t.id AND ft.approved
       WHERE t.category = ${cat} AND ft.file_id IN (${visible}) GROUP BY t.id ORDER BY files DESC, t.name`);
  const [doctypes, years, units] = await Promise.all([byCategory("doctype"), byCategory("year"), byCategory("unit")]);
  const status = await one<{ status: string; files: number }>(sql`
    SELECT status, count(*)::int AS files FROM ${lf} GROUP BY status`);
  const kinds = await one<{ kind: string; files: number; bytes: number }>(sql`
    SELECT CASE WHEN mime = 'application/pdf' THEN 'PDF'
                WHEN mime LIKE 'image/%' THEN 'Image'
                WHEN mime ~ 'word' THEN 'Word'
                WHEN mime ~ '(sheet|excel)' THEN 'Excel'
                WHEN mime ~ '(presentation|powerpoint)' THEN 'PowerPoint'
                ELSE 'Other' END AS kind,
           count(*)::int AS files, sum(size)::float8 AS bytes
      FROM ${lf} GROUP BY 1 ORDER BY files DESC`);
  const problems = await one<{ id: string; name: string; error: string | null }>(sql`
    SELECT id, name, error FROM ${lf} WHERE status = 'error' ORDER BY created_at DESC LIMIT 10`);
  const recent = await one<{ id: string; name: string; mime: string; createdAt: Date; origin: string | null }>(sql`
    SELECT f.id, f.name, f.mime, f.created_at AS "createdAt",
           (SELECT src.original_path FROM file_sources src WHERE src.file_id = f.id ORDER BY src.imported_at LIMIT 1) AS origin
      FROM ${lf} f ORDER BY f.created_at DESC LIMIT 8`);
  const myCollections = await one<{ id: string; name: string; files: number }>(sql`
    SELECT c.id, c.name, count(ci.file_id)::int AS files FROM collections c
      LEFT JOIN collection_items ci ON ci.collection_id = c.id AND ci.file_id IN (${visible})
     WHERE c.created_by IS NOT NULL GROUP BY c.id ORDER BY max(ci.created_at) DESC NULLS LAST, c.name LIMIT 8`);
  return {
    totals,
    doctypes,
    years: years.sort((a, b) => b.name.localeCompare(a.name)),
    units,
    status,
    kinds,
    problems,
    recent: recent.map((r) => ({ ...r, createdAt: new Date(r.createdAt).getTime() })),
    myCollections,
  };
}
