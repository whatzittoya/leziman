# UNRI S3 storage setup

Object storage runs on UNRI's Ceph RadosGW at `https://api-s3.unri.ac.id`. It speaks the
S3 protocol, so the AWS SDK works with the settings below.

## Rules

- **Bucket `fisip` is shared** by SASTRA prod (`sitasi/`), SASTRA QA (`sitasi-qa/`) and
  other faculty apps. Write every object under this project's own `S3_PREFIX`. Never write,
  list-and-delete, or overwrite outside that prefix.
- **Never call `PutBucketCors`** from this project. It replaces the whole bucket's CORS config
  and breaks the other apps. Add origins with SASTRA's merge script (see CORS below).
- Keep keys server-side only. Never expose them to the browser; use presigned URLs instead.
- Derive object keys on the server. Never let the client choose the path.

## Environment variables

```env
S3_ENDPOINT=https://api-s3.unri.ac.id
S3_REGION=us-east-1
S3_BUCKET=fisip
S3_PREFIX=<project-prefix>   # lowercase, unique; NOT "sitasi" or "sitasi-qa"
S3_ACCESS_KEY=<ask owner>
S3_SECRET_KEY=<ask owner>
```

## Install

```bash
pnpm add @aws-sdk/client-s3 @aws-sdk/s3-request-presigner
```

## Client

```ts
import "server-only";

import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

export const s3 = new S3Client({
  endpoint: process.env.S3_ENDPOINT ?? "https://api-s3.unri.ac.id",
  region: process.env.S3_REGION ?? "us-east-1",
  credentials: {
    accessKeyId: process.env.S3_ACCESS_KEY!,
    secretAccessKey: process.env.S3_SECRET_KEY!,
  },
  // Ceph RGW rejects the optional CRC32 checksums newer AWS SDKs send by default.
  requestChecksumCalculation: "WHEN_REQUIRED",
  responseChecksumValidation: "WHEN_REQUIRED",
  // Ceph RGW serves buckets as path segments, not subdomains.
  forcePathStyle: true,
});

const BUCKET = process.env.S3_BUCKET!;
const PREFIX = process.env.S3_PREFIX!;
const TTL_SECONDS = 300;

export const keyFor = (path: string) => `${PREFIX}/${path}`;

export function uploadObject(path: string, body: Buffer, contentType: string) {
  return s3.send(
    new PutObjectCommand({ Bucket: BUCKET, Key: keyFor(path), Body: body, ContentType: contentType }),
  );
}

export function presignUpload(path: string, contentType: string) {
  return getSignedUrl(
    s3,
    new PutObjectCommand({ Bucket: BUCKET, Key: keyFor(path), ContentType: contentType }),
    { expiresIn: TTL_SECONDS },
  );
}

export function presignDownload(path: string) {
  return getSignedUrl(s3, new GetObjectCommand({ Bucket: BUCKET, Key: keyFor(path) }), {
    expiresIn: TTL_SECONDS,
  });
}

export async function headObject(path: string) {
  const r = await s3.send(new HeadObjectCommand({ Bucket: BUCKET, Key: keyFor(path) }));
  return { size: r.ContentLength ?? null, contentType: r.ContentType ?? null };
}

export function deleteObject(path: string) {
  return s3.send(new DeleteObjectCommand({ Bucket: BUCKET, Key: keyFor(path) }));
}
```

All four settings matter: `forcePathStyle: true` and both `*Checksum*: "WHEN_REQUIRED"` lines.
Without them requests fail against Ceph.

## Browser upload flow (presigned PUT)

1. Client asks the server for an upload URL (send file name, content type, size).
2. Server validates type and size, builds the key itself, returns `presignUpload(...)`.
3. Browser `PUT`s the file to that URL with the same `Content-Type` header.
4. Client tells the server it finished. The server calls `headObject` and trusts **that**
   size/content type, not the client's, before saving the record.

Store references in the DB as `s3://fisip/<key>`, not as presigned URLs (those expire).

## CORS (only needed for browser uploads/downloads)

The bucket's CORS config is shared. Register the new origin from the SASTRA repo, which merges
instead of replacing:

```bash
node --env-file=.env.prod scripts/s3-cors.mjs https://<new-app-origin>
```

## Connection test

```bash
node --env-file=.env -e "
import('@aws-sdk/client-s3').then(async ({ S3Client, ListObjectsV2Command }) => {
  const s3 = new S3Client({
    endpoint: process.env.S3_ENDPOINT, region: 'us-east-1', forcePathStyle: true,
    credentials: { accessKeyId: process.env.S3_ACCESS_KEY, secretAccessKey: process.env.S3_SECRET_KEY },
  });
  const r = await s3.send(new ListObjectsV2Command({
    Bucket: process.env.S3_BUCKET, Prefix: process.env.S3_PREFIX + '/', MaxKeys: 5,
  }));
  console.log('ok', r.KeyCount);
});"
```

Expected on a fresh prefix: `ok 0`.

## Limits and notes

- No storage quota can be read with app keys. Ceph quotas are set by UNRI's storage admin; ask
  them for the `fisip` limit if it matters.
- No versioning and no lifecycle (auto-expiry) rules on the bucket: deletes are permanent and
  nothing is cleaned up automatically.
- Choose per-file size limits in the app (SASTRA uses 5 MB for most documents, 10 MB for final
  PDFs) and enforce them server-side via `headObject`.
- Resize images before upload; full-size phone photos add up fast.
