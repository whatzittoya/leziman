ALTER TABLE "file_pages" ADD COLUMN "ocr" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "file_pages" ADD COLUMN "tsv" "tsvector" GENERATED ALWAYS AS (to_tsvector('simple', lez_norm(text))) STORED;--> statement-breakpoint
ALTER TABLE "library_files" ADD COLUMN "search_text" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "library_files" ADD COLUMN "search_norm" text GENERATED ALWAYS AS (lez_norm(search_text)) STORED;--> statement-breakpoint
CREATE UNIQUE INDEX "collections_parent_name" ON "collections" USING btree ("parent_id","name") WHERE parent_id IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "collections_root_name" ON "collections" USING btree ("name") WHERE parent_id IS NULL;--> statement-breakpoint
CREATE INDEX "file_pages_tsv" ON "file_pages" USING gin ("tsv");--> statement-breakpoint
CREATE INDEX "library_files_search_trgm" ON "library_files" USING gin ("search_norm" gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "library_files_status_index" ON "library_files" USING btree ("status");