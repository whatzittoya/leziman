import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { Upload } from "@aws-sdk/lib-storage";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import type { Readable } from "node:stream";

/**
 * UNRI Ceph RadosGW (S3-compatible). Bucket `fisip` is shared with other faculty
 * apps: every key MUST live under S3_PREFIX, and this module never calls
 * PutBucketCors or lists/deletes outside the prefix. See doc/s3-unri-setup.md.
 * Node-safe (used by workers); Next.js code imports ./client instead.
 */
export const s3 = new S3Client({
  endpoint: process.env.S3_ENDPOINT ?? "https://api-s3.unri.ac.id",
  region: process.env.S3_REGION ?? "us-east-1",
  credentials: {
    accessKeyId: process.env.S3_ACCESS_KEY ?? "",
    secretAccessKey: process.env.S3_SECRET_KEY ?? "",
  },
  // Ceph RGW rejects the optional CRC32 checksums newer AWS SDKs send by default.
  requestChecksumCalculation: "WHEN_REQUIRED",
  responseChecksumValidation: "WHEN_REQUIRED",
  // Ceph RGW serves buckets as path segments, not subdomains.
  forcePathStyle: true,
});

const BUCKET = process.env.S3_BUCKET ?? "fisip";
const TTL_SECONDS = 300;

function prefix(): string {
  const p = process.env.S3_PREFIX;
  if (!p || p === "sitasi" || p === "sitasi-qa") {
    throw new Error("S3_PREFIX must be set to this project's own prefix");
  }
  return p;
}

/** Full object key for a path relative to this project's prefix. */
export function keyFor(path: string): string {
  if (path.includes("..") || path.startsWith("/")) {
    throw new Error(`Invalid object path: ${path}`);
  }
  return `${prefix()}/${path}`;
}

/** Reference stored in the database (never a presigned URL — those expire). */
export const s3Ref = (path: string) => `s3://${BUCKET}/${keyFor(path)}`;

/** Content-addressed layout: blobs/<sha[0:2]>/<sha>.<ext> */
export function blobPath(sha256: string, ext: string): string {
  const clean = ext.replace(/[^a-z0-9]/gi, "").toLowerCase();
  return `blobs/${sha256.slice(0, 2)}/${sha256}${clean ? `.${clean}` : ""}`;
}
export const textPath = (sha256: string) => `text/${sha256}.json`;
export const thumbPath = (sha256: string) => `thumbs/${sha256}.webp`;

export function uploadObject(path: string, body: Buffer | string, contentType: string) {
  return s3.send(
    new PutObjectCommand({ Bucket: BUCKET, Key: keyFor(path), Body: body, ContentType: contentType }),
  );
}

/** Multipart upload for large files or streams (Drive imports up to tens of MB). */
export async function uploadStream(
  path: string,
  body: Readable | Buffer,
  contentType: string,
): Promise<void> {
  const upload = new Upload({
    client: s3,
    params: { Bucket: BUCKET, Key: keyFor(path), Body: body, ContentType: contentType },
    partSize: 8 * 1024 * 1024,
    queueSize: 4,
  });
  await upload.done();
}

export function presignUpload(path: string, contentType: string) {
  return getSignedUrl(
    s3,
    new PutObjectCommand({ Bucket: BUCKET, Key: keyFor(path), ContentType: contentType }),
    { expiresIn: TTL_SECONDS },
  );
}

export function presignDownload(path: string, downloadName?: string, attachment = false) {
  return getSignedUrl(
    s3,
    new GetObjectCommand({
      Bucket: BUCKET,
      Key: keyFor(path),
      ResponseContentDisposition: downloadName
        ? `${attachment ? "attachment" : "inline"}; filename*=UTF-8''${encodeURIComponent(downloadName)}`
        : undefined,
    }),
    { expiresIn: TTL_SECONDS },
  );
}

export async function headObject(path: string) {
  const r = await s3.send(new HeadObjectCommand({ Bucket: BUCKET, Key: keyFor(path) }));
  return { size: r.ContentLength ?? null, contentType: r.ContentType ?? null };
}

export async function objectExists(path: string): Promise<boolean> {
  try {
    await headObject(path);
    return true;
  } catch (err) {
    const status = (err as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode;
    if (status === 404) return false;
    throw err;
  }
}

export function deleteObject(path: string) {
  return s3.send(new DeleteObjectCommand({ Bucket: BUCKET, Key: keyFor(path) }));
}

export async function downloadObject(path: string): Promise<Buffer> {
  const r = await s3.send(new GetObjectCommand({ Bucket: BUCKET, Key: keyFor(path) }));
  return Buffer.from(await r.Body!.transformToByteArray());
}
