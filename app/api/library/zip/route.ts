import { and, eq, inArray } from "drizzle-orm";
import { Zip, ZipPassThrough } from "fflate";
import { NextResponse } from "next/server";
import { db, schema as s } from "@/db";
import { getSession } from "@/lib/auth/session";
import { readBlob } from "@/lib/storage";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_FILES = 300;
const MAX_BYTES = 1024 * 1024 * 1024;

/** POST form field `ids` (comma-separated) → a zip of those library files, streamed. */
export async function POST(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const form = await req.formData();
  const ids = String(form.get("ids") ?? "")
    .split(",")
    .filter((id) => UUID.test(id));
  if (ids.length === 0) return NextResponse.json({ error: "No files selected" }, { status: 400 });
  if (ids.length > MAX_FILES) return NextResponse.json({ error: `At most ${MAX_FILES} files per zip` }, { status: 400 });

  const files = await db
    .select({ id: s.libraryFiles.id, name: s.libraryFiles.name, s3Key: s.libraryFiles.s3Key, size: s.libraryFiles.size })
    .from(s.libraryFiles)
    .where(
      session.role === "admin"
        ? inArray(s.libraryFiles.id, ids)
        : and(inArray(s.libraryFiles.id, ids), eq(s.libraryFiles.restricted, false)),
    );
  if (files.reduce((n, f) => n + f.size, 0) > MAX_BYTES) {
    return NextResponse.json({ error: "Selection is larger than 1 GB; download fewer files" }, { status: 400 });
  }

  // Unique, safe names inside the zip.
  const used = new Map<string, number>();
  const entryName = (name: string) => {
    const safe = name.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, "_").slice(0, 180) || "file";
    const n = used.get(safe.toLowerCase()) ?? 0;
    used.set(safe.toLowerCase(), n + 1);
    if (n === 0) return safe;
    const dot = safe.lastIndexOf(".");
    return dot > 0 ? `${safe.slice(0, dot)} (${n + 1})${safe.slice(dot)}` : `${safe} (${n + 1})`;
  };

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const zip = new Zip((err, chunk, final) => {
        if (err) return controller.error(err);
        controller.enqueue(chunk);
        if (final) controller.close();
      });
      try {
        for (const f of files) {
          const entry = new ZipPassThrough(entryName(f.name)); // stored: PDFs/images are already compressed
          zip.add(entry);
          entry.push(new Uint8Array(await readBlob(f.s3Key)), true);
        }
        zip.end();
      } catch (e) {
        controller.error(e);
      }
    },
  });

  const stamp = new Date().toISOString().slice(0, 10);
  return new NextResponse(stream, {
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": `attachment; filename="library-${stamp}.zip"`,
      "Cache-Control": "no-store",
    },
  });
}
