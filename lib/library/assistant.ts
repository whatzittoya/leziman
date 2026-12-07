/**
 * Read-only library tools shared by the MCP server (`app/api/mcp/route.ts`) and the
 * Telegram assistant (`worker/telegram.ts`). Node-safe: no Next.js imports.
 *
 * Every tool takes a viewer; restricted files are visible to admins only, and the
 * Telegram bot always passes `isAdmin: false` so restricted files never leave the website.
 * Long digit runs (NIP/NIK, phone numbers, account numbers) are masked in any text returned.
 */
import { and, asc, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import type { Database } from "@/db/node";
import * as s from "@/db/schema";
import { searchLibrary } from "./search";
import { HL_START, HL_STOP } from "./snippet";

export type Viewer = { userId: string; isAdmin: boolean };

const MAX_TEXT_CHARS = 8000;

/** Masks 10+ digit runs (allowing spaces/dots/dashes inside), e.g. NIP, NIK, phone numbers. */
export const maskNumbers = (t: string) => t.replace(/\d(?:[\s.\-]?\d){9,}/g, "[nomor disamarkan]");

const clip = (t: string, n: number) => (t.length > n ? t.slice(0, n) + "…" : t);

export const toolSchemas = {
  search_files: {
    description:
      "Search the FISIP document library by words in the file name, summary, tags, people and the document text. " +
      "Use short keyword queries (Indonesian words work best), e.g. 'SKP Mita Rosaliza 2024' or 'laporan survei kepuasan triwulan'. " +
      "Returns up to `limit` files with id, name, year, type, unit, tags and a short summary.",
    input: {
      query: z.string().min(1).describe("Keywords to search for"),
      year: z.number().int().optional().describe("Only files from this year"),
      limit: z.number().int().min(1).max(20).optional().describe("Maximum files to return (default 8)"),
    },
  },
  get_file: {
    description: "Details of one library file: name, summary, year, type, unit, page count, tags, folders it was imported from.",
    input: { id: z.string().uuid().describe("File id from search_files") },
  },
  read_file_text: {
    description:
      "Read the extracted text of a file (OCR for scans) to answer a question about its content. " +
      `Returns at most ${MAX_TEXT_CHARS} characters; ask for specific pages of long files.`,
    input: {
      id: z.string().uuid().describe("File id from search_files"),
      fromPage: z.number().int().min(1).optional().describe("First page (default 1)"),
      toPage: z.number().int().min(1).optional().describe("Last page (default: as many as fit)"),
    },
  },
} as const;

type Input<K extends keyof typeof toolSchemas> = z.infer<z.ZodObject<(typeof toolSchemas)[K]["input"]>>;

async function visibleFile(db: Database, id: string, viewer: Viewer) {
  const file = await db.query.libraryFiles.findFirst({ where: eq(s.libraryFiles.id, id) });
  if (!file || (file.restricted && !viewer.isAdmin)) return null;
  return file;
}

export async function searchFiles(db: Database, input: Input<"search_files">, viewer: Viewer) {
  const { hits } = await searchLibrary(db, {
    q: input.query,
    year: input.year,
    viewerIsAdmin: viewer.isAdmin,
    limit: input.limit ?? 8,
  });
  return hits.map((h) => ({
    id: h.id,
    name: h.name,
    year: h.year,
    type: h.docType,
    unit: h.unit,
    pages: h.pageCount,
    sizeKb: Math.round(h.size / 1024),
    tags: h.tags.map((t) => t.name),
    summary: h.summary ? maskNumbers(clip(h.summary, 300)) : null,
    match: h.snippet ? maskNumbers(clip(h.snippet.replaceAll(HL_START, "").replaceAll(HL_STOP, ""), 200)) : null,
    matchPage: h.page,
  }));
}

export async function getFile(db: Database, input: Input<"get_file">, viewer: Viewer) {
  const file = await visibleFile(db, input.id, viewer);
  if (!file) return null;
  const [tagRows, sources] = await Promise.all([
    db
      .select({ name: s.tags.name, category: s.tags.category })
      .from(s.fileTags)
      .innerJoin(s.tags, eq(s.tags.id, s.fileTags.tagId))
      .where(and(eq(s.fileTags.fileId, file.id), eq(s.fileTags.approved, true))),
    db.select({ path: s.fileSources.originalPath }).from(s.fileSources).where(eq(s.fileSources.fileId, file.id)),
  ]);
  return {
    id: file.id,
    name: file.name,
    title: file.title,
    summary: file.summary ? maskNumbers(file.summary) : null,
    year: file.year,
    type: file.docType,
    unit: file.unit,
    docNumber: file.docNumber,
    docDate: file.docDate,
    pages: file.pageCount,
    sizeKb: Math.round(file.size / 1024),
    hasText: file.textSource !== "none" && file.status === "indexed",
    tags: tagRows.map((t) => `${t.category}: ${t.name}`),
    folders: [...new Set(sources.map((r) => r.path).filter(Boolean))],
  };
}

export async function readFileText(db: Database, input: Input<"read_file_text">, viewer: Viewer) {
  const file = await visibleFile(db, input.id, viewer);
  if (!file) return null;
  const from = input.fromPage ?? 1;
  const to = Math.max(input.toPage ?? from + 30, from);
  const rows = await db
    .select({ page: s.filePages.page, text: s.filePages.text })
    .from(s.filePages)
    .where(eq(s.filePages.fileId, file.id))
    .orderBy(asc(s.filePages.page));
  const pages = rows.filter((r) => r.page >= from && r.page <= to);
  let out = "";
  let lastPage = from - 1;
  for (const p of pages) {
    const chunk = `--- page ${p.page} ---\n${maskNumbers(p.text)}\n`;
    if (out.length + chunk.length > MAX_TEXT_CHARS) {
      if (!out) out = clip(chunk, MAX_TEXT_CHARS);
      break;
    }
    out += chunk;
    lastPage = p.page;
  }
  return {
    name: file.name,
    totalPages: file.pageCount,
    text: out || "(no extracted text for these pages)",
    more: rows.some((r) => r.page > lastPage) ? `More text from page ${lastPage + 1}.` : null,
  };
}

/** Files the viewer may open, for delivering several at once (keeps input order). */
export async function visibleFiles(db: Database, ids: string[], viewer: Viewer) {
  if (!ids.length) return [];
  const rows = await db.select().from(s.libraryFiles).where(inArray(s.libraryFiles.id, ids));
  const byId = new Map(rows.filter((f) => viewer.isAdmin || !f.restricted).map((f) => [f.id, f]));
  return ids.map((id) => byId.get(id)).filter((f) => f !== undefined);
}

/** Runs one tool by name and returns JSON text (errors are returned, not thrown, so the model can recover). */
export async function runTool(db: Database, name: string, rawInput: unknown, viewer: Viewer): Promise<{ text: string; isError?: boolean }> {
  const schema = toolSchemas[name as keyof typeof toolSchemas];
  if (!schema) return { text: `Unknown tool ${name}`, isError: true };
  const parsed = z.object(schema.input).safeParse(rawInput);
  if (!parsed.success) return { text: `Invalid input: ${parsed.error.message}`, isError: true };
  const input = parsed.data as never;
  const result =
    name === "search_files"
      ? await searchFiles(db, input, viewer)
      : name === "get_file"
        ? await getFile(db, input, viewer)
        : await readFileText(db, input, viewer);
  if (result === null) return { text: "File not found or not available to you.", isError: true };
  return { text: JSON.stringify(result) };
}
