import "server-only";

import { eq, sql } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { readBlob } from "@/lib/storage";
import { extractFile, extractionAvailable } from "./extract";

/**
 * In-process queue: text is extracted right after an upload, one file at a time, without
 * blocking the request. Files stay "queued" (for worker/extract.ts) when the OCR tools are
 * missing or the server restarts mid-way.
 */
const state = ((globalThis as unknown as { lezExtract?: { queue: string[]; running: boolean } }).lezExtract ??= {
  queue: [],
  running: false,
});

export function queueExtraction(fileIds: string[]) {
  for (const id of fileIds) if (!state.queue.includes(id)) state.queue.push(id);
  if (!state.running) void drain();
}

async function drain() {
  state.running = true;
  let done = 0;
  try {
    if (!(await extractionAvailable())) {
      state.queue.length = 0;
      return;
    }
    while (state.queue.length) {
      const id = state.queue.shift()!;
      const file = await db.query.libraryFiles.findFirst({ where: eq(s.libraryFiles.id, id) });
      if (!file || file.status === "indexed") continue;
      try {
        await extractFile(db, file, readBlob);
        done++;
      } catch (e) {
        console.error(`extract ${file.name}:`, e instanceof Error ? e.message : e);
      }
    }
    if (done) await db.execute(sql`REFRESH MATERIALIZED VIEW CONCURRENTLY search_words`);
  } finally {
    state.running = false;
  }
}
