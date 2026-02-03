# LEZIMAN - Integrity Zone Self-Assessment Platform

> A real-time collaborative web application for managing government integrity zone evaluations with automated document management and Google Drive integration.

![Hero Screenshot](placeholder-hero.png)
*Dashboard view showing the assessment interface with real-time data synchronization*

---

## Overview

**LEZIMAN** (Lembar Kerja Evaluasi Zona Integritas Mandiri) is a full-stack web application designed to digitize and streamline the integrity zone self-assessment process for government institutions. It replaces manual paper-based evaluations with a modern, collaborative digital platform.

### The Challenge

Government institutions conduct annual integrity zone assessments involving:
- **200+ evaluation indicators** across multiple categories
- **Hundreds of supporting documents** per assessment
- **Multiple stakeholders** working simultaneously
- **Complex hierarchical data** (Areas → Sections → Questions)
- **Year-over-year comparisons** for progress tracking

Traditional methods using spreadsheets and shared folders led to version conflicts, lost documents, and inefficient workflows.

---

## Key Features

### 📊 Hierarchical Assessment Structure

![Assessment Structure](placeholder-structure.png)
*Organized assessment with Areas, Sections, and Questions*

- Two main evaluation types: **Pemenuhan** (Compliance) and **Reform**
- 6 areas per type with expandable sections
- Structured question codes (e.g., I.1.ii.a) for easy reference
- Real-time progress tracking per section

### 🔍 Intelligent Search

![Search Feature](placeholder-search.png)
*Global search with instant navigation to any indicator*

- **Cmd+K** quick search across all indicators
- Search by question text, section name, or code
- Instant navigation with visual highlighting
- Search within uploaded documents

### 📁 Automated Document Management

![Document Upload](placeholder-upload.png)
*Drag-and-drop upload with automatic folder organization*

- **Google Drive Integration** - All documents stored in organized shared drives
- **Automatic folder hierarchy** - Files organized by Year/Type/Area/Section/Question
- **Cross-reference documents** - Copy files between questions with automatic renaming
- **Direct preview links** - One-click access to any document

### 📅 Year-over-Year Comparison

![Comparison Mode](placeholder-comparison.png)
*Side-by-side comparison between assessment years*

- Compare current year with any previous assessment
- Visual diff for answers and documents
- One-click document migration from previous years
- Track institutional progress over time

### 👥 Role-Based Access

- **Admin**: Full access to all years, user management, data import/export
- **User**: Access to current open assessment year only
- Secure authentication with role-based routing

### 📤 Data Export

- **CSV Export** - Full assessment data with document links
- **Bulk Import** - CSV and Google Sheets import support
- **Migration Tools** - Dev-to-production data sync utilities

---

## Technical Architecture

### Frontend
```
Next.js 16 (App Router) + React 19 + TypeScript
├── Tailwind CSS v4 - Utility-first styling
├── Shadcn/ui - Accessible component library
├── Radix UI - Headless primitives
└── Recharts - Data visualization
```

### Backend
```
Convex - Real-time Backend-as-a-Service
├── Real-time subscriptions
├── Auto-generated TypeScript types
├── Optimistic updates
└── Built-in database with indexes
```

### Integrations
```
Google Cloud Platform
├── Google Drive API - File storage
├── Google Sheets API - Data import
└── Service Account Auth - Secure server-to-server
```

---

## Performance Optimizations

### Before Optimization
- **50+ database queries** per page load (N+1 pattern)
- **100+ WebSocket subscriptions** (per-question folder queries)
- High bandwidth usage causing service throttling

### After Optimization
- **3 parallel queries** with in-memory joins
- **Single batch subscription** for all folders
- **~95% reduction** in database reads
- Indexed queries for all filter operations

```typescript
// Optimized batch fetching with in-memory joins
const [areas, sections, questions] = await Promise.all([
  ctx.db.query("areas").collect(),
  ctx.db.query("sections").collect(),
  ctx.db.query("questions").collect(),
]);
// Build hierarchy in memory - no additional queries
```

---

## Screenshots

### Login Page
![Login](placeholder-login.png)
*Clean, minimal authentication interface*

### Main Assessment View
![Assessment](placeholder-main.png)
*Full assessment interface with navigation and data entry*

### Document Management
![Documents](placeholder-documents.png)
*File upload, preview, and cross-reference capabilities*

### Admin Dashboard
![Admin](placeholder-admin.png)
*Year management, user administration, and data import tools*

### Search Interface
![Search](placeholder-search-full.png)
*Command palette search with instant results*

### Mobile Responsive
![Mobile](placeholder-mobile.png)
*Fully responsive design for tablet and mobile access*

---

## Impact & Results

| Metric | Before | After |
|--------|--------|-------|
| Assessment completion time | 2-3 weeks | 3-5 days |
| Document retrieval | Minutes | Seconds |
| Version conflicts | Frequent | Zero |
| Data accuracy | Manual verification | Real-time validation |
| Collaboration | Sequential | Simultaneous |

---

## Tech Stack Summary

| Category | Technology |
|----------|------------|
| Framework | Next.js 16, React 19 |
| Language | TypeScript (Strict) |
| Styling | Tailwind CSS v4 |
| Components | Shadcn/ui, Radix UI |
| Backend | Convex (Real-time BaaS) |
| Database | Convex DB (Document store) |
| Auth | Custom (CryptoJS SHA256) |
| File Storage | Google Drive API |
| Icons | Lucide React |
| Forms | React Hook Form + Zod |

---

## Links

- **Live Demo**: [placeholder-demo-url]
- **Repository**: [placeholder-repo-url]

---

## My Role

As the **Full-Stack Developer**, I was responsible for:

- ✅ System architecture and database schema design
- ✅ Frontend development with Next.js and React
- ✅ Real-time backend implementation with Convex
- ✅ Google Drive API integration for document management
- ✅ Performance optimization (95% reduction in DB queries)
- ✅ Search functionality with instant navigation
- ✅ Year comparison feature development
- ✅ Role-based authentication system

---

*Built with modern web technologies for reliability, scalability, and exceptional user experience.*
