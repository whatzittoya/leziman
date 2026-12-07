# Plan: document descriptions (AI), person tags, and the ZI 2026 upload

A plan for a coding agent to carry out end to end. It assumes no earlier conversation.
Read **`CLAUDE.md`** (repo map, commands, rules) and **`doc/PLAN-library.md`** (library design and progress log) first.

## Goal

1. Every library file gets a **short description**: what the document is, who it concerns, and for what. Search can find a file by its description.
2. Every file is tagged with the **people it concerns**, so that searching a person's name finds their SK, Surat Tugas, SKP, certificates and similar documents.
3. The local folder **DATA DUKUNG ZI FISIP 2026** goes into the library: 1,070 files, 741 of them unique.
4. The **descriptions and tags are written by the coding agent running this plan**, reading each file's extracted text. No separate AI API key or service is involved.
5. The rest of **SAKIP 2025** (from Google Drive) goes into the library and gets the same treatment.

## Where things stand (2026-12-02)

- **App:** Next.js 16 with PostgreSQL 17 through Drizzle, running locally.
  - **Database:** `DATABASE_URL` in `.env.local`, database `leziman`. Start it with `brew services start postgresql@17`.
- **Storage:** files go to UNRI S3 (bucket `fisip`, prefix `leziman/`). The keys are already in `.env.local`. Never write outside the prefix; see `doc/s3-unri-setup.md`.
- **Library contents:** 61 files from the first 80 files of SAKIP 2025, with 953 pages of extracted text and 19 folders (`collections`). Tags come from file-name rules.
- **Code you will use:**

  | Path | What it does |
  |---|---|
  | `worker/import.ts` | Drive → S3 import: dedup by SHA-256, folders mirrored as collections, rule-based tags |
  | `worker/extract.ts` | text per page; OCR (`tesseract ind+eng`) for scans. The extraction logic is in `lib/library/extract.ts` |
  | `lib/library/rules.ts` | the rules that tag files from their names and paths |
  | `lib/library/organize.ts` | `ensureTag`, `applyTags`, `ensureCollectionPath`, `addToCollection`, `refreshSearchText` |
  | `lib/library/search.ts` | search (see "How search works" at the end) |
  | `lib/actions/library.ts`, `lib/actions/libraryEdit.ts` | server actions used by the UI |
  | `app/library/*` | the Drive-style UI. `components/Preview.tsx` is the details panel |

- **Rules:**
  - Nothing has been committed since the move off Convex. Commit only if the user asks; when committing, branch off `main` first.
  - The admin login is in the user's hands. Ask the user for it, and don't write it into files.
- **Tags already support people:** `tags.category` has a `person` value, `tags.aliases text[]` holds name variants, and `file_tags.source` can be `agent`, with `file_tags.confidence real`.

## Documents still to process

| Source | Where | Files | Unique | Already in library | Status |
|---|---|---|---|---|---|
| DATA DUKUNG ZI FISIP 2026 | **local folder** (below) | 1,070 | 741 | 12 | not imported |
| SAKIP 2025 | Google Drive folder `1gh_9w36f0oF7cgUAljRuM7t5cPeCxJ5z` | 932 | 852 left, 841 unique (1.58 GB) | 61 (from the first 80) | 852 not imported |
| Files already in the library | database | 61 | 61 | — | text extracted, **no descriptions** |

The full per-file list for ZI 2026, with duplicates marked, is in **`doc/inventory/zi-2026-files.md`**. It contains staff names, so it is internal only.

The SAKIP 2025 files not yet imported are listed in **`doc/inventory/sakip-2025-remaining.md`**. To refresh that list, compare `walkFolder()` against `file_sources.drive_file_id`.

Local folder path. The files are fully on disk (not online-only); reading them is instant:

```
/Users/sein/Library/CloudStorage/GoogleDrive-hussein.al.muhtadeebillah@lecturer.unri.ac.id/.shortcut-targets-by-id/1VlzpmPsMRdPklWtEQYgjGc3kwzQXpBUB/DATA DUKUNG ZI FISIP 2026
```

ZI 2026 folders, with file counts and sizes:

| Folder | Files | MB |
|---|---|---|
| A. Aspek Pemenuhan: I. Manajemen Perubahan | 184 | 369 |
| A. Aspek Pemenuhan: II. Penataan Tatalaksana | 67 | 72 |
| A. Aspek Pemenuhan: III. Penataan Sistem Manajemen SDM | 270 | 348 |
| A. Aspek Pemenuhan: IV. Penguatan Akuntabilitas | 93 | 380 |
| A. Aspek Pemenuhan: V. Penguatan Pengawasan | 90 | 112 |
| A. Aspek Pemenuhan: VI. Peningkatan Kualitas Pelayanan Publik | 154 | 196 |
| B. Aspek Reform: I–VI | 175 | 268 |
| Data Tambahan Evaluasi ZI | 14 | 53 |
| dokumen pendukung dan tambahan lainnya | 10 | 40 |
| Hasil | 10 | 38 |
| Laporan Survei Inspirasi IPAK dan IPKP | 2 | 2 |
| Manajemen Risiko | 1 | 1 |

The formats are almost all PDF: 1,063 PDF, 3 xlsx, 2 docx, 1 png, plus 5 `.DS_Store` files to skip.

## Sensitive material: read before starting

- **`Data Tambahan Evaluasi ZI/3. Tindaklanjut kasus pelecehan seksual mantan dekan pada sistem pengawasan`** (3 files) is about a sexual-harassment case.
  - Import these files as **restricted**: visible only to admins (see Step 1).
  - **Do not read their text or write descriptions or person tags for them** unless the user confirms in the conversation.
  - Give them only the folder-path tags.
- **SKP, BKD and performance-evaluation files** contain staff personal data. The user asked for these to be described by the agent session, so describe them.
  - Keep descriptions factual: whose SKP it is, which period, which unit.
  - Never copy scores, NIK/NIP numbers, phone numbers or home addresses into descriptions or tags.
- **Restricted files** stay out of the agent export entirely (Step 3).

## Step 1: Schema and app changes

1. **Migration** (`npm run db:generate` after editing `db/schema.ts`, then `npm run db:migrate`).
   - Add to `library_files`:
     - `summary text`
     - `summary_source text` (`'agent' | 'user'`)
     - `summary_by text` (agent or model name, or user id)
     - `summarized_at timestamptz`
     - `restricted boolean not null default false`
     - `doc_date date`, the date on the document if one is stated
     - `doc_number text`, e.g. "Nomor 5935/UN19.5.1/KP/2025"
   - Add a unique index on `file_sources (file_id, original_path, original_name)`, so the local importer can be re-run without duplicate sources. Check for existing duplicate rows first.
2. **`refreshSearchText`** (`lib/library/organize.ts`) also appends `summary`, `doc_number` and person-tag aliases. Name search then matches descriptions, document numbers and name variants without changing search itself.
3. **Restricted files**: non-admins must not see them anywhere.
   - `lib/library/search.ts`: add a `viewerIsAdmin` input; when false, add `NOT f.restricted`.
   - `searchLibrary`, `getLibraryFile`, `getLibraryPage`, `libraryOverview`, `/api/files/[id]` and `/api/library/zip` all check this.
   - Folder counts in `libraryFacets` exclude restricted files for non-admins.
   - In the UI, admins see a lock icon on restricted files.
4. **UI, details panel** (`app/library/components/Preview.tsx`):
   - A **Description** section under the title. Show who wrote it (a small "AI" chip when `summary_source = 'agent'`) with an **Edit** button.
   - Saving calls a new action `updateSummary({ id, summary })` in `lib/actions/libraryEdit.ts`, which sets `summary_source = 'user'`. Any signed-in user may edit; this is the same rule as for tags.
   - Show `doc_number` and `doc_date` in the metadata list when present.
   - In the Tags section, person tags use the `person` colour (already defined in `bits.tsx`). Agent-added tags show a small marker.
5. **UI, result list** (`app/library/page.tsx`): under the file name, show the description when the result has no matching text snippet (one line, truncated).
6. **Sidebar**: the `person` category already renders as "Person". Limit it to 10 entries with "Show all" (already the behaviour).

**Done when:** the type check (`npx tsc --noEmit`), `npm run lint` and `npm run build` pass, and the existing end-to-end test still passes if available (ask the user for it, or click through login, library, preview and upload).

## Step 2: Local folder importer

Create **`worker/import-local.ts`**, modelled on `worker/import.ts`. Import `./env` first, as the other workers do.

```
npx tsx worker/import-local.ts "<absolute folder path>" [--root "Arsip Drive"] [--restrict "<sub-path>"]... [--limit N] [--concurrency 4] [--dry-run]
```

- **Walking the folder:**
  - Walk the folder recursively. Skip `.DS_Store`, `Icon\r`, `desktop.ini`, `~$*`, `.~lock*`, `*.tmp` and zero-byte files.
  - The folder path is the top folder's name plus its relative sub-folders. For example, `["DATA DUKUNG ZI FISIP 2026", "A. Aspek Pemenuhan", "I. Manajemen Perubahan", …]`.
  - Work out the MIME type from the extension: pdf, doc, docx, xls, xlsx, ppt, pptx, jpg, jpeg and png, as in `EXT_BY_MIME` in `worker/common.ts`. Skip anything else and report it.
- **For each file:**
  - Read it and compute its SHA-256.
  - If that SHA-256 is already in `library_files`, reuse the row and count it as a duplicate.
  - Otherwise upload it to `blobPath(sha, ext)` using `uploadObject`, or `uploadStream` above 8 MB, and insert a row with `status = 'queued'` and the doc type, year and unit from `classify()`.
  - Insert a `file_sources` row with `original_path` set to the folder path joined by `" / "` and `original_name` set to the file name. Use `onConflictDoNothing` on the new unique index.
  - Apply `classify()` tags and add the file to `ensureCollectionPath(db, [root, ...folders])`.
  - Set `restricted = true` when the folder path contains any `--restrict` value.
- **At the end:** run `refreshSearchText` for every file touched, then print totals (stored, duplicates, skipped, failed, bytes).
- **Shared code:** move the shared "store a buffer as a library file" logic out of `worker/import.ts` into `lib/library/ingest.ts`, and use it from both importers. Keep `worker/import.ts` working.
- **Dry run:** `--dry-run` prints counts and the first 20 paths, and writes nothing.

**Run:**

```
npx tsx worker/import-local.ts "<ZI folder path>" --root "Arsip Drive" \
  --restrict "3. Tindaklanjut kasus pelecehan seksual" --concurrency 4
npx tsx worker/extract.ts --concurrency 4          # text + OCR; ~1 h for ~730 files
```

**Done when:**
- `library_files` grows by about 729 rows.
- Every ZI file appears in `file_sources`; there are 1,070 rows, because duplicates get extra sources.
- A rerun stores 0 new files.
- The folder tree shows Library › Arsip Drive › DATA DUKUNG ZI FISIP 2026 › A. Aspek Pemenuhan › ….
- The 3 sensitive files are `restricted`.
- After extraction, `select status, count(*) from library_files group by 1` shows almost everything `indexed`. Retry failures with `--retry`.

## Step 3: Descriptions and person tags by the agent session

The agent running this plan does the reading and writing itself, in batches, using two scripts.

### 3a. `worker/describe-export.ts`: write batches to read

```
npx tsx worker/describe-export.ts --out .describe/batches --batch-size 20 [--only-missing] [--limit N]
```

- **Which files:**
  - only `restricted = false` and `status = 'indexed'`;
  - with `--only-missing` (the default), only files whose `summary` is null;
  - ordered by `created_at`.
- **One JSON file per batch** (`batch-0001.json`, …), each an array of objects:
  `{ id, name, paths[], pageCount, existingTags[{name,category}], text }`.
- **What `text` contains:**
  - Pages 1–2 in full, plus the first 600 characters of each later page up to page 6. Cap it at **4,000 characters**.
  - Collapse whitespace.
  - If the file has no text, set `text: ""`. The description then comes from the name and path only, and must say so.
- **Also write** `.describe/people.json`: every existing person tag (`name`, `slug`, `aliases`), so names stay consistent across batches.
- **Keep `.describe/` out of git** (add it to `.gitignore`): it contains document text.

### 3b. The agent reads each batch and writes results

For each `batch-NNNN.json`, read it, then write `.describe/results/batch-NNNN.json`: an array with one object per input file:

```json
{
  "id": "uuid",
  "summary": "SK Dekan FISIP UNRI tentang penetapan Tim Kerja Pembangunan Zona Integritas tahun 2025, memuat susunan tim dan tugasnya.",
  "docType": "SK Dekan",
  "docNumber": "52624/UN19.5.1/KP/2025",
  "docDate": "2025-03-14",
  "year": 2025,
  "persons": [
    { "name": "Joko Waluyo", "role": "ditugaskan" },
    { "name": "Niski Feronika", "role": "ditugaskan" }
  ],
  "units": ["Ilmu Administrasi"],
  "topics": ["Zona Integritas", "Tim Kerja"],
  "confidence": 0.9
}
```

**Writing rules** (repeat these to yourself before each batch):

- **Summary:**
  - Bahasa Indonesia, 1–2 sentences, at most about 300 characters.
  - Say what the document is, what it decides or reports, for which unit or period, and who it is about.
  - No opinions, and don't invent facts. If the text is empty or unreadable, write "Dokumen tanpa teks terbaca; deskripsi dari nama berkas." plus what the name says.
- **docType:** reuse an existing type where it fits: SK Dekan, SKP, LAKIN, Notula, Renstra, Perjanjian Kinerja, Rencana Aksi, Rencana Kinerja, RKA, ToR, SOP, Surat Tugas, Berita Acara, Daftar Hadir, Undangan, Pedoman, Matriks, Laporan. Add new ones only when none fits, e.g. Sertifikat, Surat Edaran, Survei, Dokumentasi, Panduan Aplikasi.
- **persons:**
  - **Who:** the people the document is *about*:
    - the person appointed, assigned or rotated;
    - the SKP or BKD owner;
    - the certificate holder;
    - the members named in a team SK.
  - **Who not:**
    - Skip the signing official (Dekan, Wakil Dekan) unless they are also a subject.
    - Skip people who are only on attendance lists, unless the list is the document's main content and has fewer than 15 people.
  - **How many:** at most 30 per file. For a long annex, take the first 30 and say so in the summary ("dan N lainnya").
  - **Name format:** strip academic and civil titles, ranks and NIP/NIK (Dr., Prof., Drs., Hj., H., S.Sos., M.Si., M.Phil., Ph.D., S.E., S.Kom., M.A.P. and the like), then title-case: "Dr. Muchid, S.Sos., M.Phil." → "Muchid".
  - **Reuse names:** check `people.json` and the names already used in this run, and reuse an existing spelling when it is clearly the same person. Spelling variants (e.g. "Nadhra" from a file name) go into `aliases` through the apply step: add `"alias": "<as written>"` to the person object.
- **Never** put NIP/NIK, phone numbers, addresses, salaries or performance scores in any field.
- **year / docDate / docNumber:** only when stated in the text or the name; otherwise leave them out.
- **confidence:** below 0.6 when the text is poor or only the name was used.

### 3c. `worker/describe-apply.ts`: write results into the database

```
npx tsx worker/describe-apply.ts .describe/results/batch-0001.json [...more files]
```

- **Validate every entry before writing anything:**
  - the id exists and is not restricted;
  - the summary has 20–400 characters;
  - names contain no digits;
  - at most 30 persons.
  - Report and skip invalid entries.
- **Write the file fields:** `summary`, `summary_source='agent'`, `summary_by` (a `--by` argument, default `"claude-code session"`), `summarized_at=now()`, `doc_number`, `doc_date`, and `year` only if it is null.
- **Never overwrite a summary whose `summary_source = 'user'`.**
- **Tags:**
  - **People:** an `ensureTag` with `category: "person"` and slug from `slugify(name)`. Append each `alias` to `tags.aliases` without duplicates.
  - **docType, units, topics:** existing categories `doctype`, `unit`, `topic`.
  - **How tags are linked:** link them with `file_tags.source = 'agent'`, `confidence`, and `approved = true`; the user wants them live straight away (the review queue comes later). Never remove existing `rule`, `path` or `user` tags.
- **Finish:** run `refreshSearchText` for the batch and print what changed: files described, new person tags, aliases added.

### 3d. Working through the batches

- About 37 batches for ZI 2026 and about 42 for SAKIP, at 20 files each.
- After each batch, write its result file, then run apply. That way a context reset loses at most one batch.
- Track progress with `select count(*) filter (where summary is not null), count(*) from library_files where not restricted`.
- Every 10 batches, re-export `people.json`, because new names have been added.
- **Quality check after the first 2 batches:** open 5 files in the UI, compare each description with the document, and adjust your rules before continuing.

**Done when:**
- All non-restricted, indexed files have a summary.
- Searching a person's name in the library finds their documents. Try 5 names taken from file names, such as "Joko Waluyo", "Niski Feronika" or "Nadhra"; each should show the SK, Surat Tugas or SKP files about that person.
- `select count(*) from tags where category='person'` looks sensible: hundreds, not thousands of near-duplicates. Spot-check for duplicates with `select name from tags where category='person' order by name`, merge any you find, and record the merges in the summary.

## Step 4: The rest of SAKIP 2025 (Drive)

```
npx tsx worker/import.ts 1gh_9w36f0oF7cgUAljRuM7t5cPeCxJ5z --concurrency 6   # resumable; skips the 80 already imported
npx tsx worker/extract.ts --concurrency 4
```

Then repeat Step 3 for the new files (`describe-export --only-missing`).

- **Timing:** about 2 h for the import (the trial took 11 min per 80 files) and about 1 h for extraction.
- **Alternative:** if the user also has SAKIP 2025 synced locally, `worker/import-local.ts` on that folder is much faster. Both write the same rows; matching SHA-256s make them merge.

## Step 5: Wrap-up

- **Update `doc/PLAN-library.md`** (Progress section): what was imported, the counts, how long it took, and anything left over.
- **Update `CLAUDE.md`:** add the new workers to the command list, and `summary` / `restricted` to the data model notes.
- **Tick `doc/inventory/zi-2026-files.md`,** or regenerate it from the database.
- **Report to the user:**
  - the totals: files, duplicates merged, pages, descriptions, person tags;
  - 3 example searches with what they returned;
  - files that failed or have no text;
  - anything unclear about people's identities (likely duplicate names).

## Known limits and gotchas

- **The source-file rule:** check the size of the source file before running any script that edits it in place. In Python, read the file before opening it with `'w'`.
  - An earlier edit emptied `app/library/page.tsx` by doing both in one expression, and it was recovered only from the dev server's source maps.
  - Prefer the Edit tool, or a helper that asserts exactly one match before writing.
- **Synonyms:** search has no synonym table yet ("lakin" does not match "laporan kinerja" in text). Descriptions and tags cover most of this.
- **Zip downloads** are capped at 300 files or 1 GB.
- **In-app text reading** after an upload only runs where poppler and tesseract are installed. Otherwise files stay `queued` until `worker/extract.ts` runs.

## How search works (for reference)

- **The name line:** file name, Drive or local paths, tag names and aliases. After this plan it also includes the summary and the document number.
  - Matched with trigram word similarity of at least 0.5.
  - Every word must match; numbers must match exactly.
- **Page text:** full-text search where every word must appear on the same page. Typos are corrected against the documents' own vocabulary (the `search_words` view, refreshed by the extract worker).
- **Ranking:** name matches count 2×, plus how strongly the text matched. The best page and a snippet are returned.
- **Browsing a folder** (no search words) shows only the files directly in that folder. A search inside a folder covers all folders below it.
