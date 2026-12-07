/**
 * Library search in PostgreSQL (node-safe: used by the server action, workers and the MCP server).
 *
 * Query syntax:  free words  tag:skp  year:2025  in:<collectionId>
 *  - name/path/tags: every word must fuzzily match (pg_trgm word_similarity ≥ 0.5); numbers match exactly
 *  - content: every word must appear on one page; misspelled words are expanded to the closest
 *    real words from the `search_words` vocabulary (e.g. "notulensii" → "notulensi")
 * Results rank name matches above content matches and carry the best page + a highlighted snippet.
 */
import { sql, type SQL } from "drizzle-orm";
import type { Database } from "@/db/node";
import { norm, slugify } from "./rules";

export type LibrarySearchInput = {
  q?: string;
  tags?: string[];
  year?: number;
  collectionId?: string;
  /** Browsing a folder: only files directly in `collectionId` (not in its sub-folders). */
  direct?: boolean;
  /** Browsing the root: only files that are in no folder at all. */
  unfiled?: boolean;
  /** Admins also see restricted files; everyone else never does. */
  viewerIsAdmin?: boolean;
  limit?: number;
  offset?: number;
};

export type LibraryHit = {
  id: string;
  name: string;
  mime: string;
  size: number;
  year: number | null;
  docType: string | null;
  unit: string | null;
  pageCount: number | null;
  status: string;
  textSource: string | null;
  nameScore: number;
  page: number | null;
  snippet: string | null;
  tags: { slug: string; name: string; category: string }[];
  paths: string[];
  collections: number;
  createdAt: number;
  /** Every page where all query words appear (up to 50). */
  pages: number[];
  summary: string | null;
  restricted: boolean;
};

import { HL_START, HL_STOP } from "./snippet";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function parseQuery(input: LibrarySearchInput) {
  const tags = new Set((input.tags ?? []).map(slugify));
  let year = input.year;
  let collectionId = input.collectionId;
  const words: string[] = [];
  for (const tok of (input.q ?? "").match(/\S+:"[^"]+"|\S+/g) ?? []) {
    const m = /^(tag|year|in):"?([^"]+)"?$/i.exec(tok);
    if (m?.[1].toLowerCase() === "tag") tags.add(slugify(m[2]));
    else if (m?.[1].toLowerCase() === "year" && /^\d{4}$/.test(m[2])) year = Number(m[2]);
    else if (m?.[1].toLowerCase() === "in" && UUID.test(m[2])) collectionId = m[2];
    else words.push(...norm(tok).split(" ").filter(Boolean));
  }
  return { words: [...new Set(words)].slice(0, 8), tags: [...tags], year, collectionId };
}

export async function searchLibrary(db: Database, input: LibrarySearchInput): Promise<{ hits: LibraryHit[]; words: string[]; terms: string[] }> {
  const { words, tags, year, collectionId } = parseQuery(input);
  const limit = Math.min(Math.max(input.limit ?? 50, 1), 200);
  const offset = Math.max(input.offset ?? 0, 0);

  return db.transaction(async (tx) => {
    await tx.execute(sql`SELECT set_config('pg_trgm.word_similarity_threshold', '0.5', true),
                                set_config('pg_trgm.similarity_threshold', '0.45', true)`);

    // Content query: each word → (word:* | closest vocabulary words); numbers stay exact.
    const groups: string[] = [];
    const terms = new Set<string>(words);
    for (const w of words) {
      if (/^\d+$/.test(w) || w.length < 3) {
        groups.push(w);
        continue;
      }
      // A word that exists in the documents is taken as spelled right: no fuzzy expansion
      // (otherwise "anggaran" would also match "pelanggaran").
      const known = await tx.execute(sql`SELECT 1 FROM search_words WHERE word = ${w}`);
      const res = known.rows.length
        ? { rows: [] as { word: string }[] }
        : await tx.execute<{ word: string }>(sql`
            SELECT word FROM search_words
             WHERE word % ${w}
                OR (left(word, 2) = left(${w}, 2) AND abs(length(word) - ${w.length}) <= 2
                    AND levenshtein(word, ${w}) <= ${w.length >= 6 ? 2 : 1})
             ORDER BY levenshtein(word, ${w}), word <-> ${w}, ndoc DESC LIMIT 4`);
      const alts = new Set([`${w}:*`, ...res.rows.map((r) => r.word)]);
      res.rows.forEach((r) => terms.add(r.word));
      groups.push(`(${[...alts].join(" | ")})`);
    }
    const tsq = groups.join(" & ");

    const nameConds: SQL[] = words.map((w) =>
      /^\d+$/.test(w) ? sql`f.search_norm ~ ${`\\m${w}\\M`}` : sql`${w} <% f.search_norm`,
    );
    const nameScore = words.length
      ? sql.join(
          words.map((w) => sql`word_similarity(${w}, f.search_norm)`),
          sql` + `,
        )
      : sql`0`;

    const filters: SQL[] = [sql`true`];
    if (!input.viewerIsAdmin) filters.push(sql`NOT f.restricted`);
    if (year) filters.push(sql`f.year = ${year}`);
    for (const t of tags) {
      filters.push(sql`EXISTS (SELECT 1 FROM file_tags ft JOIN tags t ON t.id = ft.tag_id
                               WHERE ft.file_id = f.id AND ft.approved AND (t.slug = ${t} OR ${t} = ANY(t.aliases)))`);
    }
    if (collectionId && input.direct) {
      filters.push(sql`EXISTS (SELECT 1 FROM collection_items ci WHERE ci.collection_id = ${collectionId}::uuid AND ci.file_id = f.id)`);
    } else if (collectionId) {
      filters.push(sql`EXISTS (
        WITH RECURSIVE sub AS (SELECT id FROM collections WHERE id = ${collectionId}::uuid
                               UNION ALL SELECT c.id FROM collections c JOIN sub ON c.parent_id = sub.id)
        SELECT 1 FROM collection_items ci JOIN sub ON sub.id = ci.collection_id WHERE ci.file_id = f.id)`);
    } else if (input.unfiled) {
      filters.push(sql`NOT EXISTS (SELECT 1 FROM collection_items ci WHERE ci.file_id = f.id)`);
    }
    const where = sql.join(filters, sql` AND `);

    const nameHit = nameConds.length ? sql.join(nameConds, sql` AND `) : sql`true`;
    const pages = words.length
      ? sql`SELECT p.file_id, p.page, p.text, ts_rank(p.tsv, q) AS rank
              FROM file_pages p, to_tsquery('simple', ${tsq}) q
             WHERE p.tsv @@ q`
      : sql`SELECT NULL::uuid AS file_id, NULL::int AS page, NULL::text AS text, 0::real AS rank WHERE false`;

    const rows = await tx.execute<Record<string, unknown>>(sql`
      WITH matches AS (${pages}),
      page_hits AS (
        SELECT DISTINCT ON (file_id) file_id, page, text, rank,
               (SELECT array_agg(m2.page ORDER BY m2.page) FROM matches m2 WHERE m2.file_id = m.file_id) AS pages
          FROM matches m ORDER BY file_id, rank DESC, page),
      scored AS (
        SELECT f.id,
               CASE WHEN ${nameHit} THEN ${nameScore} ELSE 0 END AS name_score,
               ph.page, ph.pages, ph.text AS page_text, coalesce(ph.rank, 0) AS rank
          FROM library_files f
          LEFT JOIN page_hits ph ON ph.file_id = f.id
         WHERE ${where} AND (${words.length === 0 ? sql`true` : sql`(${nameHit}) OR ph.file_id IS NOT NULL`})
      )
      SELECT f.id, f.name, f.mime, f.size, f.year, f.created_at, f.doc_type, f.unit, f.page_count, f.status, f.text_source, f.summary, f.restricted,
             sc.name_score, sc.page, sc.pages,
             CASE WHEN sc.page_text IS NULL THEN NULL ELSE
               ts_headline('simple', sc.page_text, to_tsquery('simple', ${tsq || "x"}),
                 ${`MaxFragments=2, MaxWords=22, MinWords=8, FragmentDelimiter= … , StartSel=${HL_START}, StopSel=${HL_STOP}`})
             END AS snippet,
             (SELECT coalesce(json_agg(json_build_object('slug', t.slug, 'name', t.name, 'category', t.category)
                       ORDER BY t.category, t.name), '[]')
                FROM file_tags ft JOIN tags t ON t.id = ft.tag_id WHERE ft.file_id = f.id AND ft.approved) AS tags,
             (SELECT coalesce(json_agg(DISTINCT src.original_path), '[]') FROM file_sources src WHERE src.file_id = f.id) AS paths,
             (SELECT count(*) FROM collection_items ci WHERE ci.file_id = f.id)::int AS collections
        FROM scored sc JOIN library_files f ON f.id = sc.id
       ORDER BY ${words.length ? sql`(sc.name_score * 2 + sc.rank * 10) DESC, f.created_at DESC` : input.direct || input.unfiled ? sql`f.name` : sql`f.created_at DESC`}
       LIMIT ${limit} OFFSET ${offset}`);

    const hits = rows.rows.map((r) => ({
      id: r.id as string,
      name: r.name as string,
      mime: r.mime as string,
      size: Number(r.size),
      year: (r.year as number) ?? null,
      docType: (r.doc_type as string) ?? null,
      unit: (r.unit as string) ?? null,
      pageCount: (r.page_count as number) ?? null,
      status: r.status as string,
      textSource: (r.text_source as string) ?? null,
      nameScore: Number(r.name_score ?? 0),
      page: (r.page as number) ?? null,
      snippet: (r.snippet as string | null)?.replace(/\s+/g, " ").trim() ?? null,
      tags: r.tags as LibraryHit["tags"],
      paths: r.paths as string[],
      collections: r.collections as number,
      createdAt: new Date(r.created_at as string).getTime(),
      pages: ((r.pages as number[] | null) ?? []).slice(0, 50),
      summary: (r.summary as string | null) ?? null,
      restricted: Boolean(r.restricted),
    }));
    return { hits, words, terms: [...terms] };
  });
}

export { snippetParts } from "./snippet";
