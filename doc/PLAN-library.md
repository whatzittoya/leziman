# FISIP Document Library in leziman (S3 + fuzzy search + tags + multi-collections + MCP)

## Context
FISIP UNRI keeps a large number of administrative files in Google Drive. One example is `SAKIP 2025`: 957 files, 420 MB, about 89% PDFs, folders up to 7 levels deep, and files up to 74 MB.
- **Problem:** the folder tree is the only way files are organised. The same file gets copied into several places (SAKIP, ZI, audit) and nothing can be searched by content.
- **Goal:** move the whole FISIP Drive into UNRI's S3 (Ceph RGW, bucket `fisip`, own prefix; see `~/Downloads/s3-unri-setup.md`) behind a library inside leziman, with:
  - fuzzy search by file name and by content, filterable by tag;
  - many-to-many grouping: one stored file can belong to many collections, such as a SAKIP component, a ZI area or an LKE question;
  - organising with as little manual work as possible.

**Findings that shape the design**
- Most sampled PDFs are scans: in 3 of 4 checked, `pdftotext` returned 0 characters. **OCR (Indonesian + English) is required** for content search.
- Reading through the local Drive mount takes minutes per file. **The importer must read through the Drive API**, using the service account that already exists in `lib/google/credentials.ts`. Drive's `md5Checksum` lets it skip files it has already imported.
- The same documents appear several times under different names (for example `Dokumen Evaluasi (2).pdf`). **Storing files by content hash** removes duplicates automatically.

**Decisions made by the user**
- Build it inside leziman.
- Self-host on a UNRI VPS, which allows Meilisearch.
- AI tagging is done by an **external AI agent connecting over MCP**; the app does not call an LLM itself.
- The first import covers the **whole FISIP drive**.

## ⚠️ Decision 2026-12-02: PostgreSQL only (replaces Convex and Meilisearch)
Where this section conflicts with the rest of the plan, this section wins.

- **The database is PostgreSQL 17.**
  - Locally it is Homebrew `postgresql@17`, database `leziman`, `DATABASE_URL` in `.env.local`.
  - Later it moves to the UNRI VPS, using `docker-compose.yml` or a native install.
- **Convex goes away entirely.**
  - The tables in `convex/schema.ts` become SQL tables with real foreign keys and `ON DELETE CASCADE`.
  - Queries move to Drizzle ORM with `pg`.
  - Convex mutations become Next.js server actions and route handlers, each guarded by `requireUser()`.
  - The `useQuery` real-time updates are replaced by server components plus `router.refresh()` and revalidation after a change.
  - Convex's "Convex patterns" notes in CLAUDE.md need rewriting after the move.
- **Relations:**
  - The hierarchy stays as forms → areas → sections → questions, linked by foreign keys.
  - Many-to-many uses link tables: `file_tags(file_id, tag_id)`, `collection_items(collection_id, file_id)`, and `question_files(question_id, year, user_id, file_id, column_id)`.
- **Search is done in Postgres** with `pg_trgm`, `unaccent` and full-text search (`simple` config). No Meilisearch.
  - **Tested locally on the 933 real SAKIP 2025 file names.** The test is in schema `searchtest`, function `searchtest.search(q)`:
    - every query word must match; a word matches if `t <% doc` with `word_similarity_threshold` at 0.5;
    - **numbers and years must match exactly**, otherwise "2024" matches "2025";
    - exact word matches get a bonus, and matches in the file name weigh twice as much as matches in the path;
    - results: `notulensi rapat dph oktobr` finds RAPAT DPH OKTOBER, `renstar fisip` finds the RENSTRA files, `isso 21001 audit` finds the ISO 21001 audits;
    - each query takes about 70–150 ms as a full scan.
  - **Still to do:**
    - A **synonym table** that expands the query before searching (`lakin` ↔ `laporan kinerja`, `sk` ↔ `surat keputusan`, `skp` ↔ `sasaran kinerja pegawai`, `notula` ↔ `notulensi`, `tendik` ↔ `tenaga kependidikan`).
    - **Index-first candidate selection** for the whole drive: pick candidates with the GIN trigram index or the `tsvector`, then score only those.
    - **Content search:** a `file_pages(file_id, page, text, tsv)` table. Highlights come from `ts_headline` on the matching page only.
    - **Filter counts** with `GROUP BY` over the filtered set.
    - Meilisearch can be added later only if content search gets slow.
- **Revised phase order:**
  1. **P0b:** Drizzle setup, SQL schema for the existing data plus the library tables, a one-time Convex → Postgres data copy script (using Convex `exportAllData` in `convex/migrations.ts`), and auth on Postgres.
  2. **P0c:** rewrite the 24 files that use Convex (admin pages, `/lke`, `lib/service/*`) to call server actions.
  3. **Then** the library phases as below, on Postgres.

## Architecture
```
Browser ──Next.js (leziman)──► Convex (metadata: files, tags, collections, jobs)
   │  presigned PUT/GET           ▲
   ▼                              │ ConvexHttpClient
UNRI S3  fisip/<S3_PREFIX>/ ◄── ingest-worker (Node, Docker on VPS) ──► Meilisearch (Docker)
                                   pdftotext · ocrmypdf(tesseract ind+eng) · pdftoppm thumbs
External AI agent ──MCP (/api/mcp, token)──► search / read text / suggest tags / file into collections
```

### S3 key layout (all under `S3_PREFIX`, decided on the server)
- `blobs/<sha[0:2]>/<sha256>.<ext>`: the original file, stored once per unique content.
- `text/<sha256>.json`: extracted text for each page, including OCR output.
- `thumbs/<sha256>.webp`: a thumbnail of the first page.
- The database stores `s3://fisip/<key>`. Downloads use presigned GET URLs that expire after 300 s.

## Data model (new tables in `convex/schema.ts`)
- **`library_files`**
  - Content: `sha256` (indexed, unique), `s3Key`, `mime`, `size`, `pageCount`, `title`, `originalName`.
  - Extracted metadata: `docType?`, `year?`, `unit?`, `people[]`.
  - Processing: `status` (`queued|extracting|ocr|indexed|error`), `textSource` (`native|ocr|none`), `error?`.
  - Ownership: `createdBy`, `createdAt`.
- **`file_sources`**
  - Fields: `fileId`, `driveFileId?`, `driveMd5?`, `originalPath`, `originalName`, `importedAt`.
  - One file can have many sources, which is how duplicates are recorded.
- **`tags`**: `name`, `slug`, `category` (`doctype|unit|year|person|period|topic|custom`), `color`, `aliases[]`.
- **`file_tags`**
  - Fields: `fileId`, `tagId`, `source` (`path|rule|agent|user`), `confidence?`, `approved`.
  - Indexes: `by_file`, `by_tag`, `by_approved`.
- **`collections`**
  - Fields: `name`, `parentId?` (nested), `kind` (`manual|smart`), `smartQuery?` (a saved search), `color`.
  - LKE link: `formId?`, `questionId?`, `year?`.
- **`collection_items`**: `collectionId`, `fileId`, `order`, `note?`, `addedBy`. This is the many-to-many link that lets a file be reused.
- **`tag_rules`**: `field` (`name|path|content`), `pattern` (regex), `tagId`, `enabled`.
- **`ingest_jobs`**
  - Fields: `kind` (`drive_import|upload|reindex|ocr`), `payload`, `status`, `attempts`, `error?`.
  - The worker claims jobs through a mutation.
- **`api_tokens`**: `userId`, `name`, `hash`, `scopes`, `lastUsedAt`. Used for MCP and the worker.
- **LKE change:** add `libraryFileId?` to the existing `files` table.

## Ingestion pipeline (`worker/`: a new Node package that runs in Docker)
1. **Drive importer:**
   - Walks a Drive folder ID recursively through the Drive API: `files.list` with `md5Checksum, size, mimeType, parents`.
   - Is resumable and idempotent: it skips any `driveFileId` + `md5` pair it has already seen.
   - Exports Google Docs and Sheets as PDF or XLSX.
   - Ignores `.ini` and `.DS_Store` files.
2. Download the file as a stream, compute its sha256, and **dedup**. If the hash already exists, add only a `file_sources` row and the path-based tags and collection, then stop.
3. Upload the original to `blobs/`. Files over 5 MB use multipart upload. The upload uses the client settings from the setup doc (`forcePathStyle`, checksum `WHEN_REQUIRED`).
4. Extract text:
   - PDFs: run `pdftotext` page by page. Any page with fewer than ~40 characters goes through `ocrmypdf -l ind+eng --skip-text`.
   - Images: `tesseract`.
   - DOCX, XLSX and PPTX: `mammoth`, `xlsx` and `officeparser`.
   - Save the result to `text/`.
5. Create a thumbnail with `pdftoppm -f 1 -l 1` and save it to `thumbs/`.
6. **Automatic organisation, no AI involved:**
   - **Folder path becomes collections:** recreate the Drive tree as nested manual collections under "Arsip Drive/…", so the familiar structure is still there.
   - **Folder names become tags:** strip numeric prefixes (`8. RENCANA SKP TAHUN BERJALAN` → `Rencana SKP`).
   - **Seed rules for document type:** `SKP`, `SK Dekan`, `Notula/Notulensi`, `SOP`, `ToR`, `Renstra`, `LAKIN`, `Perjanjian Kinerja`, `RKA`, `Surat Tugas`, `Daftar Hadir`, `ISO`.
   - **Seed rules for periods and units:**
     - Years match `20\d\d`.
     - Months match Indonesian month names and `TW I–IV`.
     - Units are the department and programme names (Adm Publik, Adm Bisnis, Sosiologi, Ilmu Komunikasi, Ilmu Pemerintahan, HI, UPW).
     - Staff status: `PNS`, `PPPK`, `Tendik`, `Dosen`.
   - **People:** match names against the users list and against folder names in the per-person SKP folders.
7. Index the file in Meilisearch and set `status=indexed`.

**Throughput:** OCR is the bottleneck, at roughly 2–5 s per page. The worker therefore:
- runs N parallel OCR processes (configurable);
- processes jobs in priority order, so that file name, path and tag search work right away and content search follows as OCR finishes;
- shows progress on an admin page.

## Search (Meilisearch)
- **Index `pages`:** one document per page, with `id=sha:page`, `fileId`, `title`, `name`, `paths[]`, `tags[]`, `collections[]`, `docType`, `year`, `unit`, `people[]`, `mime` and `content`.
  - `distinct: fileId`, so each file appears once in results, at its best-matching page.
  - Highlighting and cropping on `content`, so results show the matching sentence and its page number.
- **Index `files`:** one document per file, holding name, path and tag fields, for instant search-as-you-type of file names.
- **Settings:**
  - Searchable fields: `name`, `title`, `tags`, `paths`, `people`, `content`.
  - Facet fields: `tags`, `collections`, `docType`, `year`, `unit`, `mime`, `textSource`.
  - Typo tolerance stays on.
  - Indonesian synonyms: `notula↔notulensi`, `sk↔surat keputusan`, `skp↔sasaran kinerja pegawai`, `tendik↔tenaga kependidikan`.
- **Who talks to Meilisearch:** only the server, through `/api/library/search`. That route adds the user's permissions as a filter. The browser never sees the Meilisearch key.
- **Query syntax** in the search box: `tag:skp year:2025 unit:sosiologi "rapat dph"`. It is parsed into Meilisearch filters plus free text.
- Convex stays the source of truth. Convex mutations queue a `reindex` job whenever tags or collections change.

## UI (`app/library/…`, linked from both the admin sidebar and the `/lke` header)
- **Search-first home:**
  - A large search box, also opened with ⌘K, with instant results.
  - A facet sidebar with counts.
  - Filter chips.
  - Grid or list view with thumbnails.
  - The text snippet that matched, with its page number.
- **Preview drawer:**
  - Opens the PDF through a presigned URL at the matching page.
  - Shows metadata, tags (edit inline), every collection the file belongs to, and every original Drive path.
- **Bulk actions:** select many files with shift-click, then tag, untag, add to or remove from a collection, or download as a zip.
- **Collections sidebar:**
  - Nested collections, with drag-and-drop to file things.
  - **Smart collections** are saved searches that update themselves (for example `docType:SKP year:2025 unit:Sosiologi`).
  - One file can sit in any number of collections without being copied.
- **Review queue:**
  - Tags suggested by the agent or by rules, waiting for approval. Approve one file, one tag across all its files, or everything above a confidence level.
  - Untagged files.
  - Files where OCR failed.
  - Possible duplicates.
- **Upload:**
  - Drag-and-drop files or whole folders.
  - Uses the presigned PUT flow from the setup doc: the server builds the key, then confirms the upload with `headObject`. The worker then processes the file.
- **Admin pages:**
  - Imports: paste a Drive folder ID, start the import, watch progress.
  - Tag and rule editor, with a preview of how many files a rule matches.
  - API tokens.

## MCP server (`app/api/mcp/route.ts`, Streamable HTTP, `@modelcontextprotocol/sdk`)
- **Auth:** a bearer token from `api_tokens`, created by an admin.
- **Tools:**
  - `search_files(query, filters, limit)`
  - `get_file(id)`: metadata, tags and collections.
  - `get_file_text(id, pages?)`
  - `list_review_queue(kind, limit)`: untagged files, unclassified files, or files with no collection.
  - `list_tags()`, `list_collections(tree)`
  - `suggest_tags(fileId, tags[], confidence)`: writes `source=agent, approved=false`, so a human reviews them.
  - `set_metadata(fileId, docType/year/unit/people/title)`: also staged for review.
  - `create_collection(name, parentId?)`, `add_to_collection(collectionId, fileIds[])`
  - `create_smart_collection(name, query)`
  - `get_download_url(id)`
- **Typical use:** connect Claude to the MCP server and ask it to go through the untagged SKP documents, suggest a type, unit and person for each, and file them into SAKIP 2025 › Komponen 2. An admin then approves the batch in the review queue.
- **Privacy:** document text only leaves UNRI when an admin connects an agent and gives it a token. Tokens are scoped (`read`, `suggest`, `write`).

## LKE integration (reuse instead of copy)
- **Upload from an LKE question:** the file becomes a library file and is added to the question's collection. The question's `files` row stores `libraryFileId`.
- **Copy to another question:** `MoveFileDialog` adds a link to the target question instead of making a Drive copy, so `prepareFileCopy`, `finalizeFileCopy` and `lib/service/copy-file.ts` are no longer needed.
- **"Attach from library" in the upload dialog:** search the library and pick existing files to attach.
- **Migration:**
  - The Drive importer also brings in the files already referenced in `files`, matched by `fileId` = `driveFileId`, and fills in `libraryFileId`.
  - Drive upload code stays until that migration has been verified.

## Security prerequisites (required before S3 goes live)
- **Remove `app/api/google/route.ts`.** It returns the service-account private key to anyone who calls it.
- **Server-side session:**
  - At login (`convex/auth.ts:signIn`), issue an HMAC-signed httpOnly cookie.
  - Add a `requireUser()` helper in `lib/auth/session.ts`.
  - Every `/api/library/*` route, every presign endpoint and every server action checks it.
  - Convex mutations called from the server take a server secret argument, instead of trusting a `userId` sent by the client.
- **Keep secrets on the server:** S3 keys, the Meilisearch master key and the Drive service-account key never reach the browser.
- **Follow the S3 setup rules:** never call `PutBucketCors`; register the app's origin with SASTRA's merge script.

## Files to add or change
- **New:**
  - `lib/s3/client.ts`: copied from the setup doc, plus multipart upload.
  - `lib/search/meili.ts`
  - `lib/auth/session.ts`
  - `convex/library.ts`, `convex/tags.ts`, `convex/collections.ts`, `convex/ingest.ts`
  - `app/library/**`
  - `app/api/library/{search,presign-upload,confirm-upload,download}/route.ts`
  - `app/api/mcp/route.ts`
  - `worker/` (`index.ts`, `drive.ts`, `extract.ts`, `ocr.ts`, `rules.ts`, `Dockerfile`)
  - `docker-compose.yml` (Next.js, Meilisearch, worker)
- **Changed:**
  - `convex/schema.ts`
  - `app/lke/components/{DocumentUploadDialog,MoveFileDialog,QuestionRow}.tsx`
  - `app/admin/layout.tsx` (navigation)
  - `lib/labels.ts` (new strings)
- **Reused:**
  - `lib/google/credentials.ts` and `lib/google/google-drive.ts`: Drive auth and listing.
  - `lib/utils/kode.ts:sanitizeFolderName`: cleaning up folder names for tags.
  - The `ConvexHttpClient` pattern from `lib/service/upload.ts`.
  - shadcn components in `components/ui`: command, sheet, badge, checkbox.

## Phases
| Phase | What | Deliverable |
|---|---|---|
| 0 | Security fixes, S3 client, env, docker-compose (Meilisearch), server session | Connection test prints `ok 0` |
| 1 | Schema, worker, Drive importer, text extraction and OCR, path and rule tagging | SAKIP 2025 fully imported and indexed |
| 2 | Meilisearch indexes and `/library` search UI with facets and preview | Fuzzy search by name and content works |
| 3 | Tags and collections UI, bulk actions, smart collections, rule editor | Organising with no per-file clicks |
| 4 | MCP server, tokens, review queue | An agent tags a batch and an admin approves it |
| 5 | LKE integration and migration of Drive references | LKE questions link to library files |
| 6 | Import the whole FISIP drive (throttled, resumable) and confirm the storage quota with the UNRI storage admin | Full archive in S3 |

## Verification
- **S3:** run the connection test from the setup doc. Upload, presign GET and delete a test object, and confirm with ListObjectsV2 that nothing exists outside `S3_PREFIX`.
- **Import:**
  - Import SAKIP 2025.
  - Check that `library_files` plus duplicates equals 957 minus the junk files, and that each duplicate group has one blob and several `file_sources` rows.
  - Re-run the import and confirm nothing new is written.
- **OCR:**
  - Spot-check 10 scanned SKP PDFs: searching a staff member's name from the document body should return the file at the right page.
  - A misspelled query (`notulensi rapat dph oktobr`) should still find `10. 16102025 RAPAT DPH OKTOBER.pdf`.
- **Grouping:**
  - Add one file to three collections, check that it is one S3 object with three `collection_items` rows, and that searching with a `collection:` filter works for each.
  - A smart collection should update when a tag changes.
- **MCP:**
  - Connect Claude Code to `/api/mcp` with a `suggest`-scoped token.
  - Run `list_review_queue` then `suggest_tags`, and check that the suggestions appear in the review queue unapproved.
  - A `write` call with that token must be rejected.
- **Security:**
  - `/api/google` returns 404.
  - Library routes return 401 without a session.
  - The presign route ignores any path sent by the client.
- **LKE:** attach a library file to two questions, and check there is no Drive copy and that both show the same file.
- Run `npm run lint` and `npm run build`.
## Design system and screens (canvas: https://claude.ai/artifact/ADKmbdx37bhxvB6Qk5kkrD)
- **Search first, structure second.** One search box that understands typos and `tag:` / `year:` / `in:` filters, with facet chips under it. Facets narrow the results and never replace search. "Clear all" resets every filter at once.
- **Three panes, as in Finder and Paperless:**
  - Library navigation: views, a collection tree, smart collections.
  - Results: a dense list with thumbnails, the text that matched with its page number, tag chips, and how many collections the file is in.
  - Preview: open at the matching page, metadata, tags, collections, and the original Drive paths, so it is clear the file is stored only once.
- **Saved views become smart collections** (the Paperless pattern), shown in the sidebar.
- **Sticky bulk-action bar** when files are selected: tag, add to collection, download as zip.
- **Command palette (⌘K)** that finds files, collections, tags and actions in one place, with keyboard hints.
- **Review queue** where rule and agent suggestions are grouped by tag and approved in bulk. Suggestions show their confidence and where they came from. Agents connected over MCP can only suggest.
- **Assessment (LKE) as cards instead of a wide table:**
  - an outline with completion per area;
  - evidence attached from the library ("also used in N places");
  - suggested library files for any question that still needs evidence.
- **Visual system:**
  - Inter for text, IBM Plex Mono for codes.
  - Background #F7F7F5, ink #18181B, one accent (#1D4ED8, UNRI blue).
  - Tag colours by category: doc type in blue, unit in teal, year in grey, component in violet.
  - Dark app rail on the left.
  - This also fixes the current `globals.css`, which sets Arial even though Geist is loaded.
  - All colour pairs pass 4.5:1 contrast.


## Progress
- **2026-12-02 — Phase 0 done:**
  - Removed `app/api/google/route.ts` (it leaked the service-account key).
  - Added `lib/s3/client.ts`, the signed session cookie (`lib/auth/session.ts`, `lib/auth/actions.ts`), `.env.example`, `docker-compose.yml` (Meilisearch), and the Inter/Plex fonts with the new colour tokens.
  - The build passes.
- **S3 connected (2026-12-02):**
  - It uses the same key pair as SASTRA, on bucket `fisip`, with prefix `leziman`.
  - Listing, writing, reading and deleting all work, and the 27-check end-to-end test passes on S3.
  - **Still to do:** register the app's origin for browser uploads with SASTRA's `scripts/s3-cors.mjs` once its URL is known.
- **2026-12-02:** PostgreSQL 17 installed locally and fuzzy search tested (see the decision section).
- **2026-12-02 — P0b and P0c done, Convex removed.**
  - **Database:** a Drizzle schema of 17 tables, with foreign keys, cascades and the library tables, migrated into local Postgres.
  - **Login:** bcrypt passwords and a signed session cookie. Every server action checks it. Public signup is removed.
  - **Pages:** the pages use `useQuery` / `useMutation` through `lib/data/hooks.ts`.
  - **Files:** uploads go into the library, stored once by SHA-256. They are kept in S3, or in `.storage/` until keys exist.
  - **Copying between items** now links the same file instead of copying it. **Removing** a file from an item leaves it in the library. The Drive folder links are gone.
  - **Tested:** an end-to-end test of 27 checks passes: auth, forms, answers, upload, dedup, reuse and removal, permissions, cascades.
- **2026-12-02 — Phase 1 workers and search are done.**
  - **`worker/import.ts`** copies Drive into S3.
    - Files are de-duplicated by SHA-256. Each Drive folder becomes a nested collection under "Arsip Drive".
    - Tags come from name and path rules (`lib/library/rules.ts`). On the 933 SAKIP names, 95% get a document type and 100% get a year.
    - It can be resumed: files already imported (same Drive id and md5) are skipped.
  - **`worker/extract.ts`** extracts the text of each page.
    - `pdftotext` for PDFs that contain text; scanned pages go through `tesseract ind+eng`.
    - docx, pptx and xlsx are read from their XML; doc, xls and ppt are converted with LibreOffice first.
  - **Search** is `lib/library/search.ts`, exposed as the actions `searchLibrary` and `libraryFacets`. It covers names, paths and tags, plus page text.
    - Misspelled words are expanded to real words from the documents (trigram similarity and Levenshtein distance), so "kinreja" finds "kinerja". Correctly spelled words are not expanded.
    - Each result carries the best-matching page and a highlighted snippet. Searches take 20–80 ms.
  - **Trial run:** the first 80 files of SAKIP 2025 → 61 stored (19 duplicates), 952 pages, 42 files OCR'd.
    - Import took 11 min (179 MB) and extraction 3.6 min.
    - The whole folder is 932 files, 1.78 GB.
  - **VPS packages:** `poppler-utils tesseract-ocr tesseract-ocr-ind unzip libreoffice-core`.
- **2026-12-02 — `/library` screen built.**
  - **Layout:** a dark icon rail and three panes.
    - **Sidebar:** a collection tree with distinct file counts, and tag facets grouped by category.
    - **Results:** a search box (`/` to focus, debounced, `tag:` and `year:` filters) with filter chips and Clear all. Each result shows a snippet with its page number, the other matching pages, tags and the Drive folder.
    - **Preview:** a PDF or image viewer opened at the matching page, with the extracted text and the query words highlighted, including typo-expanded words.
    - **File details:** metadata, tags, collections, the "stored once" list of Drive locations, and Open and Download.
  - **URL:** the whole view lives in the URL (`?q= &tag= &year= &in= &file= &page=`), so a view can be shared as a link.
  - **Keyboard:** ↑ and ↓ move through results, Enter opens the file, Esc closes the preview.
  - **Links to it** are in the admin sidebar and the assessment header.
  - **Tested** in Chrome through Playwright, with no console errors.
- **2026-12-02 — Organize, upload, ⌘K, overview; Drive-style redesign.**
  - **Tags:** add or remove them in the details panel. The "Add" picker can also create a new tag.
  - **Collections:** create, rename, add sub-collections and delete from the sidebar. Deleting a collection keeps its files. Anyone can create one; only its creator or an admin can edit or delete it.
  - **Bulk selection:** a pill toolbar to tag, add to a collection (or create one on the spot), download as a zip (`POST /api/library/zip`, streamed with fflate) or remove from the current collection.
  - **Upload:** the "+ New" menu or drag-and-drop anywhere.
    - Up to 50 MB per file; the same file uploaded twice is stored once.
    - Files get rule-based tags and go into the open collection.
    - Their text is read right away in the app (`lib/library/extractQueue.ts`, which shares `lib/library/extract.ts` with the worker).
  - **⌘K palette:** finds files with matching snippets, collections and tags, and runs actions.
  - **`/library/overview`:** totals, document types, years, text-reading status, file formats, recent files, people's collections.
  - **Look:** Google Drive-style tokens (`#f8fafd` background, white rounded panels, pill search, "+ New", `#c2e7ff` selection) in `app/globals.css`. They apply app-wide.
  - **Tested:** all of it in Chrome via Playwright, plus the 27-check end-to-end test.
- **2026-12-02 — Agent descriptions, ZI and SAKIP imports (doc/PLAN-describe-import.md, steps 1–5).**
  - **Imports:**
    - The ZI 2026 folder: 1,070 Drive sources became 741 stored files.
    - The SAKIP folder: 824 new files, 28 duplicates merged into existing files, 80 unchanged, 0 failed, in 1,415 s.
    - The library now holds 1,607 files (3.0 GB) from 2,002 source paths.
  - **Text:**
    - 1,605 files indexed: 408 native, 1,167 OCR and 30 with no text (mostly photos), 22,985 pages in all (7,167 of them OCR).
    - `extract.ts` claims files atomically, so several workers can run at once. `--reverse` takes the newest first.
    - The final runs used `--max-ocr-pages 10` to keep the queue moving. Pages past the 10th of a scan are not OCRed, and `--retry` does not pick such files up again.
    - When an insert fails, the error now carries the driver's `cause`.
  - **Descriptions:**
    - 1,602 files have an agent summary, written in 14 rounds of `describe-export` → `describe-apply`.
    - 258 person tags remain after merging 8 spelling variants into one tag each: Dzulgarnain→Dzulqarnain, Maryono→Mariyono, Agustin→Augustin, Kasmiruddin→Kasmirudin, Sidig→Sidiq, M. Saeri→Saeri, Tempati→Tampati, and a stray "Jan-Ags" prefix. Each old spelling is kept as an alias.
    - **Person policy:**
      - SKP, BKD and reward files tag the person they are about.
      - Disciplinary files (warnings, summons, sanctions) and lists of 15 or more names tag nobody.
      - No NIP/NIK, phone numbers, addresses, salaries or scores appear in any field.
  - **Restricted:** the 3 files in the sexual-harassment follow-up folder are `restricted`. Their text was not read; they have no summary and no person tags.
  - **Known gaps:**
    - **76 scanned SKPs have upside-down pages.** Tesseract here does not detect page orientation, so their OCR text is unreadable. Their summaries say so and carry confidence 0.6. Re-OCR them after rotating the pages (`tesseract --psm 0` or `ocrmypdf --rotate-pages`).
    - **2 files are broken at the source:** `0301 NOTULEN & DOKUMENTASI PENYERAHAN ST ROTASI PEGAWAI 6 JANUARI 2025.docx` is 0 bytes, and `9. Laporan Pojok P2K tahun 2025.pdf` is truncated (zero-filled tail, no trailer). Both need a fresh copy from the owner.
- **Next:**
  - Re-OCR the rotated SKP scans.
  - The review queue and the MCP server.
  - Decide who may see SKP (personal data).
  - The MCP server for the tagging agent.
