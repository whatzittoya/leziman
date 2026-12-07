# Configurable Form & Document Platform

Built with [Next.js](https://nextjs.org) and [Convex](https://convex.dev). The default branding is **LEZIMAN** — edit `config/branding.ts` to rebrand.

## Concept

Each deployment hosts an arbitrary number of **forms**. A form is a tab in the user view, with:
- a custom hierarchy of Areas → Sections → Indicators (labels per form)
- a custom column list (text, textarea, select, attachment)
- its own year cycles (`lke_years` scoped per form)
- automatic Google Drive folder structure for any attachment column

Admins build forms entirely through the UI under **Admin → Forms** — no code changes required to add a new use case (integrity zone reviews, SAKIP, audits, document archives, etc.).

## Getting Started

### 1. Start Convex

```bash
npm run convex
```

Signs you in, configures the project, writes `CONVEX_URL` to `.env.local`, and starts watching the backend.

### 2. Start Next.js

In another terminal:

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

### 3. Bootstrap

1. Sign up the first admin user via `/login`.
2. Go to **Admin → Forms** and click **Seed default** (or **Add Form**).
3. Open the form to define your columns and labels.
4. Add **Areas → Sections → Indicators** via the admin pages.
5. Open the user view at **/lke** to start filling in submissions.

## Environment Variables

`/.env.local`:

| Var | Purpose |
| --- | --- |
| `CONVEX_URL`, `NEXT_PUBLIC_CONVEX_URL` | Convex deployment (auto-written by `npm run convex`) |
| `GOOGLE_SVC` | Base64-encoded service-account credentials |
| `NEXT_PUBLIC_SHARED_DRIVE_ID` | Drive folder ID where the form hierarchy is rooted |
| `NEXT_PUBLIC_DEMO_MODE` | Set to `true` to redirect Drive links to `/demo` |

## Resetting Data

Dev environments often start with stale ZI-shaped data. **Admin → Forms → Reset everything** wipes all forms, areas, sections, indicators, submissions, files, folders, years, then re-seeds a single default form. Users are preserved.

## Project Structure

- `convex/schema.ts` – database schema (forms, form_columns, submission_values, hierarchy)
- `convex/forms.ts` – form + column CRUD
- `convex/lke.ts` – year cycles, hierarchy queries, submission upsert, folder + file copy
- `convex/seed.ts` – wipe + seed mutations
- `app/admin/forms` – admin forms UI
- `app/lke` – user view with dynamic columns
- `lib/google` – Drive API wrappers
- `lib/service` – server actions for upload / copy / delete that thread Drive + Convex

## Learn More

- [Next.js documentation](https://nextjs.org/docs)
- [Convex documentation](https://docs.convex.dev)

## Deploy

Deploys cleanly on Vercel; configure the env vars above before first build.
