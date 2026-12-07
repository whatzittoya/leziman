import "server-only";

import { createReadStream } from "node:fs";
import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";

/**
 * Blob storage. Uses UNRI S3 when S3_ACCESS_KEY is set, otherwise a local
 * `.storage/` folder (development only) so the app works before keys exist.
 */
export const storageMode: "s3" | "local" = process.env.S3_ACCESS_KEY ? "s3" : "local";

const LOCAL_ROOT = path.join(process.cwd(), ".storage");

function localPath(p: string) {
  const full = path.resolve(LOCAL_ROOT, p);
  if (!full.startsWith(LOCAL_ROOT + path.sep)) throw new Error("Invalid storage path");
  return full;
}

export async function putBlob(p: string, body: Buffer, contentType: string) {
  if (storageMode === "s3") {
    const { uploadObject } = await import("./s3/client");
    await uploadObject(p, body, contentType);
    return;
  }
  const full = localPath(p);
  await mkdir(path.dirname(full), { recursive: true });
  await writeFile(full, body);
}

export async function blobExists(p: string) {
  if (storageMode === "s3") {
    const { objectExists } = await import("./s3/client");
    return objectExists(p);
  }
  return stat(localPath(p)).then(
    () => true,
    () => false,
  );
}

/** S3: a 5-minute presigned URL. Local: null (the caller streams with openLocalBlob). */
export async function downloadUrl(p: string, fileName: string, attachment = false): Promise<string | null> {
  if (storageMode === "s3") {
    const { presignDownload } = await import("./s3/client");
    return presignDownload(p, fileName, attachment);
  }
  return null;
}

export function openLocalBlob(p: string) {
  return Readable.toWeb(createReadStream(localPath(p))) as ReadableStream;
}

export async function readBlob(p: string): Promise<Buffer> {
  if (storageMode === "s3") {
    const { downloadObject } = await import("./s3/client");
    return downloadObject(p);
  }
  return readFile(localPath(p));
}
