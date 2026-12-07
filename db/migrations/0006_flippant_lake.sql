ALTER TABLE "library_files" ADD COLUMN "summary" text;--> statement-breakpoint
ALTER TABLE "library_files" ADD COLUMN "summary_source" text;--> statement-breakpoint
ALTER TABLE "library_files" ADD COLUMN "summary_by" text;--> statement-breakpoint
ALTER TABLE "library_files" ADD COLUMN "summarized_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "library_files" ADD COLUMN "restricted" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "library_files" ADD COLUMN "doc_date" date;--> statement-breakpoint
ALTER TABLE "library_files" ADD COLUMN "doc_number" text;--> statement-breakpoint
CREATE UNIQUE INDEX "file_sources_file_path_name" ON "file_sources" USING btree ("file_id","original_path","original_name");