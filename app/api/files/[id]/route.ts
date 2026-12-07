import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db, schema as s } from "@/db";
import { getSession } from "@/lib/auth/session";
import { downloadUrl, openLocalBlob } from "@/lib/storage";

/** Opens a library file for a signed-in user: redirect to a short-lived S3 URL, or stream from local storage. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const file = await db.query.libraryFiles.findFirst({ where: eq(s.libraryFiles.id, id) });
  if (!file || (file.restricted && session.role !== "admin")) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const attachment = new URL(req.url).searchParams.has("download");
  const url = await downloadUrl(file.s3Key, file.name, attachment);
  if (url) return NextResponse.redirect(url);

  return new NextResponse(openLocalBlob(file.s3Key), {
    headers: {
      "Content-Type": file.mime,
      "Content-Disposition": `${attachment ? "attachment" : "inline"}; filename*=UTF-8''${encodeURIComponent(file.name)}`,
      "Cache-Control": "private, max-age=300",
    },
  });
}
