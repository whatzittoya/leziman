-- Vocabulary of every word that appears in extracted page text. Used to expand a
-- (possibly misspelled) query word into the real words it most likely means,
-- which gives typo-tolerant full-text search. Refresh after extraction runs:
--   REFRESH MATERIALIZED VIEW CONCURRENTLY search_words;
CREATE MATERIALIZED VIEW IF NOT EXISTS search_words AS
  SELECT word, ndoc FROM ts_stat('SELECT tsv FROM public.file_pages')
  WHERE length(word) BETWEEN 3 AND 40 AND word !~ '^[0-9]+$';
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS search_words_word ON search_words (word);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS search_words_trgm ON search_words USING gin (word gin_trgm_ops);
