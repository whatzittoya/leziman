# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Development Commands

```bash
npm run dev            # Next.js dev server (needs local PostgreSQL running)
npm run build          # Production build
npm run lint           # ESLint

# Database (PostgreSQL 17, Drizzle)
brew services start postgresql@17     # local DB (database "leziman", DATABASE_URL in .env.local)
npm run db:generate    # create a migration after editing db/schema.ts
npm run db:migrate     # apply migrations
npx tsx db/seed.ts <admin-user> <password>   # create/reset an admin + the Default form
npm run db:studio      # browse data

# Library workers (need GOOGLE_SVC + S3_* in .env.local; poppler, tesseract with `ind`, unzip; soffice optional)
npx tsx worker/import.ts <driveFolderId> [--limit N] [--dry-run]   # Drive → S3 (dedup) + collections + rule tags
npx tsx worker/import-local.ts "<abs folder>" [--restrict "<sub-path>"]... [--dry-run]  # local folder → S3, same as import.ts
npx tsx worker/extract.ts [--retry] [--max-ocr-pages 40] [--concurrency 2] [--reverse]  # text per page, OCR for scans; files are claimed atomically, so several workers can run at once (--reverse = newest first)

# Agent descriptions (doc/PLAN-describe-import.md, Step 3); .describe/ holds document text and is git-ignored
npx tsx worker/describe-export.ts --out .describe/batches [--batch-size 20] [--all]  # JSON batches to read
npx tsx worker/describe-apply.ts .describe/results/batch-0001.json [...]           # write summaries + agent tags

# Assistant access (read-only library tools in lib/library/assistant.ts)
npx tsx worker/mcp-token.ts create <username> "<name>" | list | revoke <id>   # bearer tokens for /api/mcp
npx tsx worker/telegram.ts   # Telegram bot (TELEGRAM_BOT_TOKEN, TELEGRAM_BOT_USERNAME, AWS_REGION, AWS_BEARER_TOKEN_BEDROCK, APP_URL); systemd unit leziman-telegram on the VPS
```

## Project Overview

A **generic, admin-configurable form-and-document platform** for any administrative use case (integrity zone reviews, SAKIP, audits, document archives, etc.). The legacy LEZIMAN / Integrity Zone naming is preserved only as the default branding in `config/branding.ts`; the actual data model is form-driven.

### Stack
- **Frontend**: Next.js 16, React 19, TypeScript, Tailwind CSS v4
- **Database**: PostgreSQL 17 via Drizzle ORM (`db/schema.ts`, migrations in `db/migrations`)
- **Backend**: Next.js server actions in `lib/actions/*` (every action checks the session)
- **Auth**: username/password (bcrypt) → signed httpOnly cookie (`lib/auth/session.ts`); `AuthContext` re-validates it on load
- **File Storage**: library files stored once by SHA-256 in UNRI S3 (`lib/s3/client.ts`), or `.storage/` locally when `S3_ACCESS_KEY` is unset (`lib/storage.ts`). Google Drive is only used for importing.
- **UI**: Shadcn/ui in `/components/ui`

### Data Model

```
forms ─┬─ form_columns          # admin-defined cells per row (text|textarea|select|attachment)
       ├─ areas → sections → questions   (FK ON DELETE CASCADE all the way down)
       └─ form_years            # year cycles per form

submissions (user × question × year)
 ├── submission_values           # one value per column
 └── submission_files ──→ library_files   # evidence = links, never copies

library_files ─┬─ file_sources   # where each stored file came from (merged duplicates; unique per file+path+name)
               ├─ file_pages     # extracted/OCR text per page (content search)
               ├─ file_tags ──→ tags
               └─ collection_items ──→ collections (nested; manual or smart)
```

`library_files` also carries `summary` (+ `summary_source` agent|user, `summary_by`, `summarized_at`), `doc_number`, `doc_date`, and `restricted` (admins only: every search, preview, page, overview, `/api/files` and zip route filters it out for non-admins). Person tags (`tags.category = 'person'`, name variants in `aliases`) come from the describe workflow.

Hierarchy depth is fixed at four (Form → Area → Section → Question). The labels for the three levels below `form` are stored on the `forms` row (`areaLabel`, `sectionLabel`, `questionLabel`). Questions keep the legacy field name `pilihan_jawaban` in what actions return.

### Key Directories
- `/app` – Next.js App Router pages
  - `/admin` – CRUD for forms, columns, areas, sections, indicators, years, users, CSV imports
  - `/lke` – user assessment view with dynamic columns
  - `/api/files/[id]` – opens a library file for a signed-in user (S3 presigned redirect or local stream)
  - `/api/mcp` – MCP server (Streamable HTTP, stateless, bearer token from `api_tokens`): search_files, get_file, read_file_text, get_download_link
  - `/telegram` – a signed-in user links their Telegram account (one-time code → `/start <code>` to the bot)
- `/db` – Drizzle schema, migrations, seed (`seed-form.ts` is shared with the admin "reset" action)
- `/lib/actions` – server actions (`forms`, `hierarchy`, `lke`, `library`, `search`, `imports`, `seed`, `users`)
- `/lib/api.ts` + `/lib/data/hooks.ts` – client side: `useQuery(api.x.y, args | "skip")` / `useMutation(api.x.y)`; every mutation refetches all mounted queries
- `/lib/s3`, `/lib/storage.ts` – blob storage (`lib/s3/core.ts` is node-safe for workers)
- `/lib/library` – node-safe library logic: `rules.ts` (auto-tags from name/path), `organize.ts` (tags, collections, search text), `search.ts` (fuzzy + content search)
- `/worker` – CLI workers run with tsx outside Next.js (`import.ts`, `import-local.ts`, `extract.ts`, `describe-export.ts`, `describe-apply.ts`); import `./env` first. Storing bytes as a library file is shared in `lib/library/ingest.ts`
- `/config/branding.ts` – product name / tagline / metadata
- `/lib/labels.ts` – centralised UI strings
- `doc/PLAN-library.md` – roadmap for the FISIP document library

### Authentication Flow
1. `/login` calls the `signIn` server action → bcrypt check → signed `lez_session` cookie
2. Server actions call `signedIn()` / `adminOnly()` / `actingUser()` from `lib/actions/_shared.ts`; never trust a `userId` from the client (only admins may act for another user)
3. No public signup: admins create users in Admin → Users
4. Role-based routing: admin → `/admin`, user → `/lke`

### Data-layer Patterns
- Add a query/mutation: export an async function from a `"use server"` file in `lib/actions`, guard it, return plain objects (`doc()` maps `id`→`_id`, Dates→ms)
- Use joins / `inArray` instead of loading whole tables; rely on FK cascades instead of manual deletes
- Search runs in PostgreSQL (`pg_trgm` + `unaccent`); see the decision section in `doc/PLAN-library.md`
  - `library_files.search_text` (name, title, summary, doc number, source paths, tag names + aliases) must be rebuilt with `refreshSearchText()` after tags or sources change
  - `search_words` (materialized view of page vocabulary, for typo expansion) is refreshed by the extract worker

### Storage Rules (UNRI S3)
- Bucket `fisip` is shared: everything under `S3_PREFIX`; never call `PutBucketCors` (see `doc/s3-unri-setup.md`)
- Object keys are derived on the server: `blobs/<sha[0:2]>/<sha>.<ext>`

### Branding & i18n
- Product name + tagline live in `config/branding.ts` (single-file rebrand)
- All static UI strings funnel through `lib/labels.ts`
- Hierarchy level labels (Area/Section/Question) are stored per-form, not in `lib/labels.ts`
- Design tokens (colours, tag colours, Inter / IBM Plex Mono) live in `app/globals.css`; the redesign canvas is linked in `doc/PLAN-library.md`
