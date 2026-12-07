/**
 * Text extraction for one library file (node-safe; used by worker/extract.ts and by the app after uploads).
 * PDF → pdftotext per page, OCR (pdftoppm + tesseract ind+eng) for pages with almost no text;
 * images → tesseract; docx/pptx/xlsx → Office XML; doc/xls/ppt → LibreOffice → PDF.
 */
import { execFile } from "node:child_process";
import { mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { eq } from "drizzle-orm";
import type { Database } from "@/db/node";
import * as s from "@/db/schema";

const run = promisify(execFile);
const sh = async (cmd: string, args: string[], timeout = 180_000) =>
  (await run(cmd, args, { timeout, maxBuffer: 256 * 1024 * 1024 })).stdout;

const MIN_PAGE_CHARS = 40;
type Page = { page: number; text: string; ocr: boolean };

const clean = (t: string) =>
  t
    .replace(/\u0000/g, "")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

export async function hasCmd(cmd: string) {
  try {
    await run("which", [cmd]);
    return true;
  } catch {
    return false;
  }
}

async function ocrImage(path: string): Promise<string> {
  return clean(await sh("tesseract", [path, "-", "-l", "ind+eng", "--psm", "3"]));
}

async function extractPdf(path: string, dir: string, maxOcr: number): Promise<{ pages: Page[]; pageCount: number }> {
  const info = await sh("pdfinfo", [path]);
  const pageCount = Number(/Pages:\s+(\d+)/.exec(info)?.[1] ?? 0);
  const raw = await sh("pdftotext", ["-layout", "-enc", "UTF-8", path, "-"]);
  const texts = raw.split("\f");
  const pages: Page[] = [];
  let ocrUsed = 0;
  for (let i = 1; i <= pageCount; i++) {
    let text = clean(texts[i - 1] ?? "");
    let ocr = false;
    if (text.replace(/\s/g, "").length < MIN_PAGE_CHARS && ocrUsed < maxOcr) {
      const prefix = join(dir, `p${i}`);
      await sh("pdftoppm", ["-r", "200", "-gray", "-png", "-f", String(i), "-l", String(i), "-singlefile", path, prefix]);
      const t = await ocrImage(`${prefix}.png`);
      await rm(`${prefix}.png`, { force: true });
      ocrUsed++;
      if (t.replace(/\s/g, "").length > text.replace(/\s/g, "").length) {
        text = t;
        ocr = true;
      }
    }
    if (text) pages.push({ page: i, text, ocr });
  }
  return { pages, pageCount };
}

const xmlText = (xml: string) =>
  xml
    .replace(/<\/(w:p|a:p|row)>/g, "\n")
    .replace(/<(w:tab|w:br)\b[^>]*\/>/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&");

async function zipEntries(path: string, pattern: RegExp): Promise<string[]> {
  const list = await sh("unzip", ["-Z1", path]);
  return list
    .split("\n")
    .filter((n) => pattern.test(n))
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
}

async function extractOffice(path: string, ext: string): Promise<Page[]> {
  if (ext === "docx") {
    return [{ page: 1, text: clean(xmlText(await sh("unzip", ["-p", path, "word/document.xml"]))), ocr: false }];
  }
  if (ext === "pptx") {
    const slides = await zipEntries(path, /^ppt\/slides\/slide\d+\.xml$/);
    const pages: Page[] = [];
    for (const [i, slide] of slides.entries()) {
      pages.push({ page: i + 1, text: clean(xmlText(await sh("unzip", ["-p", path, slide]))), ocr: false });
    }
    return pages;
  }
  // xlsx: shared strings hold almost all text; one "page" per sheet would need a full parser.
  const shared = (await zipEntries(path, /^xl\/sharedStrings\.xml$/)).length
    ? await sh("unzip", ["-p", path, "xl/sharedStrings.xml"])
    : "";
  const inline = (await zipEntries(path, /^xl\/worksheets\/sheet\d+\.xml$/)).length
    ? await sh("unzip", ["-p", path, "xl/worksheets/sheet*.xml"])
    : "";
  const inlineText = [...inline.matchAll(/<is>([\s\S]*?)<\/is>/g)].map((m) => m[1]).join("\n");
  return [{ page: 1, text: clean(xmlText(shared.replace(/<\/si>/g, "\n") + "\n" + inlineText)), ocr: false }];
}


export const REQUIRED_TOOLS = ["pdftotext", "pdftoppm", "pdfinfo", "tesseract", "unzip"];

let toolsOk: Promise<boolean> | null = null;
/** True when every required command-line tool is installed (checked once per process). */
export function extractionAvailable() {
  toolsOk ??= Promise.all(REQUIRED_TOOLS.map(hasCmd)).then((r) => r.every(Boolean));
  return toolsOk;
}

let soffice: Promise<string | null> | null = null;

export type ExtractResult = { source: "native" | "ocr" | "none"; pages: number; chars: number };

/** Extracts text for one file, writes file_pages and marks the file indexed (or error). */
export async function extractFile(
  db: Database,
  file: { id: string; s3Key: string },
  read: (key: string) => Promise<Buffer>,
  opts: { maxOcr?: number } = {},
): Promise<ExtractResult> {
  const maxOcr = opts.maxOcr ?? 40;
  soffice ??= hasCmd("soffice").then((ok) => (ok ? "soffice" : null));
  const office = await soffice;
  const dir = await mkdtemp(join(tmpdir(), "lez-extract-"));
  const ext = (/\.([a-z0-9]+)$/i.exec(file.s3Key)?.[1] ?? "").toLowerCase();
  try {
    await db.update(s.libraryFiles).set({ status: "extracting", error: null }).where(eq(s.libraryFiles.id, file.id));
    let path = join(dir, `src.${ext || "bin"}`);
    await writeFile(path, await read(file.s3Key));

    let pages: Page[] = [];
    let pageCount: number | null = null;
    if (["doc", "xls", "ppt", "rtf", "odt"].includes(ext) && office) {
      await sh(office, ["--headless", "--convert-to", "pdf", "--outdir", dir, path], 300_000);
      const pdf = (await readdir(dir)).find((n) => n.endsWith(".pdf"));
      if (!pdf) throw new Error("LibreOffice conversion failed");
      path = join(dir, pdf);
      ({ pages, pageCount } = await extractPdf(path, dir, maxOcr));
    } else if (ext === "pdf") {
      ({ pages, pageCount } = await extractPdf(path, dir, maxOcr));
    } else if (["jpg", "jpeg", "png", "tif", "tiff", "webp"].includes(ext)) {
      const text = await ocrImage(path);
      pages = text ? [{ page: 1, text, ocr: true }] : [];
      pageCount = 1;
    } else if (["docx", "pptx", "xlsx"].includes(ext)) {
      pages = (await extractOffice(path, ext)).filter((p) => p.text);
      pageCount = ext === "pptx" ? pages.length : null;
    }

    const source = pages.length === 0 ? "none" : pages.some((p) => p.ocr) ? "ocr" : "native";
    await db.transaction(async (tx) => {
      await tx.delete(s.filePages).where(eq(s.filePages.fileId, file.id));
      for (let k = 0; k < pages.length; k += 200) {
        await tx.insert(s.filePages).values(pages.slice(k, k + 200).map((p) => ({ fileId: file.id, ...p })));
      }
      await tx
        .update(s.libraryFiles)
        .set({ status: "indexed", textSource: source, pageCount, error: null })
        .where(eq(s.libraryFiles.id, file.id));
    });
    return { source, pages: pages.length, chars: pages.reduce((n, p) => n + p.text.length, 0) };
  } catch (err) {
    // Drizzle wraps driver errors: the useful reason (e.g. a constraint) is on `cause`.
    const cause = err instanceof Error && err.cause instanceof Error ? ` (${err.cause.message})` : "";
    const msg = err instanceof Error ? (err.message.split("\n")[0].slice(0, 200) + cause).slice(0, 300) : String(err);
    await db.update(s.libraryFiles).set({ status: "error", error: msg }).where(eq(s.libraryFiles.id, file.id));
    throw new Error(msg);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
