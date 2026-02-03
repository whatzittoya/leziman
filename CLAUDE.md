# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Development Commands

```bash
# Run both in separate terminals for local development
npm run convex        # Start Convex backend (watches and deploys changes)
npm run dev           # Start Next.js dev server

# Other commands
npm run build         # Production build
npm run lint          # ESLint
```

## Architecture Overview

**LEZIMAN** (Lembar Kerja Evaluasi Zona Integritas Mandiri) is an integrity zone self-assessment web application built with Next.js 16 App Router and Convex real-time backend.

### Stack
- **Frontend**: Next.js 16, React 19, TypeScript, Tailwind CSS v4
- **Backend**: Convex (real-time BaaS with auto-generated types)
- **Auth**: Custom username/password with CryptoJS SHA256 hashing
- **File Storage**: Google Drive API with service account
- **UI**: Shadcn/ui components (in `/components/ui`)

### Key Directories
- `/app` - Next.js App Router pages
  - `/admin` - Admin dashboard (user/year/area management, data import)
  - `/lke` - Main assessment interface with `/lke/components` for LKE-specific UI
  - `/api` - Next.js API routes for Google integration
- `/convex` - Backend functions (queries, mutations, schema)
- `/lib/google` - Google Drive/Sheets API integration

### Data Model
Assessment structure: **Year → Type (pemenuhan/reform) → Area → Section → Question**

Core tables in `convex/schema.ts`:
- `users` - Authentication with role (admin/user)
- `areas` → `sections` → `questions` - Hierarchical assessment structure
- `lke_years` - Assessment periods with open/closed status
- `submissions` - User answers per question per year
- `files`/`folders` - Google Drive file organization

### Authentication Flow
1. Login at `/login` with username/password
2. Password verified via SHA256 hash in `auth.signIn` mutation
3. User stored in `AuthContext` via localStorage
4. Role-based routing: admin → `/admin`, user → `/lke`

### Convex Patterns
- Queries/mutations in `/convex/*.ts` auto-generate TypeScript types in `/convex/_generated`
- Use `useQuery()` from convex/react for real-time data in client components
- Schema changes in `convex/schema.ts` auto-deploy on save

### Google Drive Integration
Files are organized hierarchically: `Year/Type/Area/Section/Question/`
- Service account credentials via `GOOGLE_SVC` env var (base64)
- 10MB file size limit (configured in `next.config.ts`)
