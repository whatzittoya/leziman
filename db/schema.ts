/**
 * PostgreSQL schema (Drizzle). Column names are snake_case in SQL and
 * camelCase in TypeScript (drizzle `casing: "snake_case"`).
 *
 * Hierarchy:  forms → areas → sections → questions   (ON DELETE CASCADE)
 * Answers:    submissions (user × question × year) → submission_values (per column)
 * Files:      library_files (stored once, by sha256) ← submission_files (many-to-many)
 * Library:    tags ↔ files (file_tags), collections ↔ files (collection_items)
 */
import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  date,
  index,
  integer,
  pgEnum,
  pgTable,
  primaryKey,
  real,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  customType,
  type AnyPgColumn,
} from "drizzle-orm/pg-core";

const tsvector = customType<{ data: string }>({ dataType: () => "tsvector" });

const id = () => uuid().primaryKey().defaultRandom();
const createdAt = () => timestamp({ withTimezone: true }).notNull().defaultNow();

export const roleEnum = pgEnum("role", ["admin", "user"]);
export const columnKindEnum = pgEnum("column_kind", ["text", "textarea", "attachment", "select"]);
export const fileStatusEnum = pgEnum("file_status", ["queued", "extracting", "ocr", "indexed", "error"]);
export const textSourceEnum = pgEnum("text_source", ["native", "ocr", "none"]);
export const tagCategoryEnum = pgEnum("tag_category", [
  "doctype", "unit", "year", "person", "period", "topic", "custom",
]);
export const tagSourceEnum = pgEnum("tag_source", ["path", "rule", "agent", "user"]);
export const collectionKindEnum = pgEnum("collection_kind", ["manual", "smart"]);

// --- Users -------------------------------------------------------------------

export const users = pgTable("users", {
  id: id(),
  username: text().notNull().unique(),
  passwordHash: text().notNull(),
  role: roleEnum().notNull().default("user"),
  createdAt: createdAt(),
});

// --- Forms & hierarchy -----------------------------------------------------------

export const forms = pgTable("forms", {
  id: id(),
  name: text().notNull(),
  slug: text().notNull().unique(),
  description: text(),
  areaLabel: text().notNull().default("Area"),
  sectionLabel: text().notNull().default("Section"),
  questionLabel: text().notNull().default("Item"),
  order: integer().notNull().default(0),
  createdAt: createdAt(),
});

export const formColumns = pgTable(
  "form_columns",
  {
    id: id(),
    formId: uuid().notNull().references(() => forms.id, { onDelete: "cascade" }),
    name: text().notNull(),
    key: text().notNull(),
    kind: columnKindEnum().notNull(),
    options: text(), // semicolon-delimited for `select`
    required: boolean().notNull().default(false),
    order: integer().notNull().default(0),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex().on(t.formId, t.key)],
);

export const areas = pgTable(
  "areas",
  {
    id: id(),
    formId: uuid().notNull().references(() => forms.id, { onDelete: "cascade" }),
    name: text().notNull(),
    kode: integer().notNull(),
  },
  (t) => [index().on(t.formId)],
);

export const sections = pgTable(
  "sections",
  {
    id: id(),
    areaId: uuid().notNull().references(() => areas.id, { onDelete: "cascade" }),
    name: text().notNull(),
    score: real().notNull().default(0),
    kode: text().notNull(),
  },
  (t) => [index().on(t.areaId)],
);

export const questions = pgTable(
  "questions",
  {
    id: id(),
    sectionId: uuid().notNull().references(() => sections.id, { onDelete: "cascade" }),
    pertanyaan: text().notNull(),
    penjelasan: text().notNull().default(""),
    kode: text().notNull(),
    pilihanJawaban: text().notNull().default(""),
  },
  (t) => [index().on(t.sectionId)],
);

export const formYears = pgTable(
  "form_years",
  {
    id: id(),
    formId: uuid().notNull().references(() => forms.id, { onDelete: "cascade" }),
    year: integer().notNull(),
    isOpen: boolean().notNull().default(true),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex().on(t.formId, t.year)],
);

// --- Submissions -----------------------------------------------------------------

export const submissions = pgTable(
  "submissions",
  {
    id: id(),
    userId: uuid().notNull().references(() => users.id, { onDelete: "cascade" }),
    questionId: uuid().notNull().references(() => questions.id, { onDelete: "cascade" }),
    year: integer().notNull(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex().on(t.userId, t.questionId, t.year), index().on(t.userId, t.year)],
);

export const submissionValues = pgTable(
  "submission_values",
  {
    id: id(),
    submissionId: uuid().notNull().references(() => submissions.id, { onDelete: "cascade" }),
    columnId: uuid().notNull().references(() => formColumns.id, { onDelete: "cascade" }),
    value: text().notNull(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex().on(t.submissionId, t.columnId)],
);

// --- Library: files stored once in S3, reused everywhere ------------------------

export const libraryFiles = pgTable(
  "library_files",
  {
    id: id(),
    sha256: text().notNull().unique(),
    s3Key: text().notNull(), // path relative to S3_PREFIX, e.g. blobs/ab/<sha>.pdf
    name: text().notNull(), // display file name
    title: text(),
    mime: text().notNull(),
    size: bigint({ mode: "number" }).notNull(),
    pageCount: integer(),
    docType: text(),
    year: integer(),
    unit: text(),
    status: fileStatusEnum().notNull().default("queued"),
    textSource: textSourceEnum(),
    error: text(),
    /** Short description of the document (written by an agent or a user). */
    summary: text(),
    summarySource: text(), // 'agent' | 'user'
    summaryBy: text(),
    summarizedAt: timestamp({ withTimezone: true }),
    /** Admin-only file (sensitive material). */
    restricted: boolean().notNull().default(false),
    docDate: date({ mode: "string" }),
    docNumber: text(),
    createdBy: uuid().references(() => users.id, { onDelete: "set null" }),
    createdAt: createdAt(),
    /** name + every source path + tag names/aliases; rebuilt by refreshSearchText(). */
    searchText: text().notNull().default(""),
    searchNorm: text().generatedAlwaysAs(sql`lez_norm(search_text)`),
  },
  (t) => [
    index("library_files_name_trgm").using("gin", sql`lower(${t.name}) gin_trgm_ops`),
    index("library_files_search_trgm").using("gin", sql`${t.searchNorm} gin_trgm_ops`),
    index().on(t.status),
  ],
);

/** Where a stored file came from (one file may have many sources = merged duplicates). */
export const fileSources = pgTable(
  "file_sources",
  {
    id: id(),
    fileId: uuid().notNull().references(() => libraryFiles.id, { onDelete: "cascade" }),
    driveFileId: text(),
    driveMd5: text(),
    originalPath: text(),
    originalName: text().notNull(),
    importedAt: createdAt(),
  },
  (t) => [
    index().on(t.fileId),
    uniqueIndex().on(t.driveFileId),
    uniqueIndex("file_sources_file_path_name").on(t.fileId, t.originalPath, t.originalName),
  ],
);

/** Extracted text per page (native or OCR) for content search. */
export const filePages = pgTable(
  "file_pages",
  {
    fileId: uuid().notNull().references(() => libraryFiles.id, { onDelete: "cascade" }),
    page: integer().notNull(),
    text: text().notNull(),
    ocr: boolean().notNull().default(false),
    tsv: tsvector().generatedAlwaysAs(sql`to_tsvector('simple', lez_norm(text))`),
  },
  (t) => [primaryKey({ columns: [t.fileId, t.page] }), index("file_pages_tsv").using("gin", t.tsv)],
);

/** Evidence attached to an answer: links a submission (and attachment column) to a library file. */
export const submissionFiles = pgTable(
  "submission_files",
  {
    id: id(),
    submissionId: uuid().notNull().references(() => submissions.id, { onDelete: "cascade" }),
    columnId: uuid().references(() => formColumns.id, { onDelete: "cascade" }),
    fileId: uuid().notNull().references(() => libraryFiles.id, { onDelete: "cascade" }),
    displayName: text().notNull(),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex().on(t.submissionId, t.columnId, t.fileId), index().on(t.fileId)],
);

export const tags = pgTable("tags", {
  id: id(),
  name: text().notNull(),
  slug: text().notNull().unique(),
  category: tagCategoryEnum().notNull().default("custom"),
  color: text(),
  aliases: text().array().notNull().default(sql`'{}'::text[]`),
  createdAt: createdAt(),
});

export const fileTags = pgTable(
  "file_tags",
  {
    fileId: uuid().notNull().references(() => libraryFiles.id, { onDelete: "cascade" }),
    tagId: uuid().notNull().references(() => tags.id, { onDelete: "cascade" }),
    source: tagSourceEnum().notNull().default("user"),
    confidence: real(),
    approved: boolean().notNull().default(true),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.fileId, t.tagId] }), index().on(t.tagId)],
);

export const collections = pgTable(
  "collections",
  {
    id: id(),
    name: text().notNull(),
    parentId: uuid().references((): AnyPgColumn => collections.id, { onDelete: "cascade" }),
    kind: collectionKindEnum().notNull().default("manual"),
    smartQuery: text(),
    color: text(),
    createdBy: uuid().references(() => users.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (t) => [
    index().on(t.parentId),
    // one child name per parent (root level uses a separate partial index)
    uniqueIndex("collections_parent_name").on(t.parentId, t.name).where(sql`parent_id IS NOT NULL`),
    uniqueIndex("collections_root_name").on(t.name).where(sql`parent_id IS NULL`),
  ],
);

export const collectionItems = pgTable(
  "collection_items",
  {
    collectionId: uuid().notNull().references(() => collections.id, { onDelete: "cascade" }),
    fileId: uuid().notNull().references(() => libraryFiles.id, { onDelete: "cascade" }),
    order: integer().notNull().default(0),
    note: text(),
    addedBy: uuid().references(() => users.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.collectionId, t.fileId] }), index().on(t.fileId)],
);

// --- Assistant access (MCP tokens, Telegram) ------------------------------------

/** Bearer tokens for the MCP server (`/api/mcp`); only the SHA-256 of the token is stored. */
export const apiTokens = pgTable("api_tokens", {
  id: id(),
  userId: uuid().notNull().references(() => users.id, { onDelete: "cascade" }),
  name: text().notNull(),
  tokenHash: text().notNull().unique(),
  lastUsedAt: timestamp({ withTimezone: true }),
  revokedAt: timestamp({ withTimezone: true }),
  createdAt: createdAt(),
});

/** A Telegram account linked to a leziman user (one Telegram account per user). */
export const telegramLinks = pgTable("telegram_links", {
  telegramUserId: bigint({ mode: "number" }).primaryKey(),
  userId: uuid().notNull().unique().references(() => users.id, { onDelete: "cascade" }),
  telegramUsername: text(),
  createdAt: createdAt(),
});

/** One-time codes a signed-in user sends to the bot (`/start <code>`) to link Telegram. */
export const telegramLinkCodes = pgTable("telegram_link_codes", {
  code: text().primaryKey(),
  userId: uuid().notNull().references(() => users.id, { onDelete: "cascade" }),
  expiresAt: timestamp({ withTimezone: true }).notNull(),
  createdAt: createdAt(),
});
