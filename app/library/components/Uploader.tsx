"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { CheckCircle2, Copy, Loader2, Upload, X, XCircle } from "lucide-react";
import { invalidateAll } from "@/lib/data/hooks";
import { uploadToLibrary } from "@/lib/actions/library";

const MAX = 50 * 1024 * 1024;
const TYPES: Record<string, true> = {
  "application/pdf": true,
  "application/msword": true,
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": true,
  "application/vnd.ms-excel": true,
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": true,
  "application/vnd.ms-powerpoint": true,
  "application/vnd.openxmlformats-officedocument.presentationml.presentation": true,
  "image/jpeg": true,
  "image/png": true,
};
export const ACCEPT = ".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.jpg,.jpeg,.png";

type Item = { key: string; name: string; status: "waiting" | "uploading" | "done" | "duplicate" | "error"; message?: string; fileId?: string };

export function useUploader(collectionId: string | null, onOpen: (fileId: string) => void) {
  const [items, setItems] = useState<Item[]>([]);
  const queue = useRef<{ key: string; file: File }[]>([]);
  const running = useRef(false);

  const set = (key: string, patch: Partial<Item>) =>
    setItems((list) => list.map((i) => (i.key === key ? { ...i, ...patch } : i)));

  const drain = useCallback(async () => {
    if (running.current) return;
    running.current = true;
    while (queue.current.length) {
      const { key, file } = queue.current.shift()!;
      set(key, { status: "uploading" });
      try {
        const form = new FormData();
        form.append("file", file);
        if (collectionId) form.append("collectionId", collectionId);
        const r = await uploadToLibrary(form);
        set(key, { status: r.duplicate ? "duplicate" : "done", fileId: r.fileId });
      } catch {
        set(key, { status: "error", message: "Upload failed" });
      }
      invalidateAll();
    }
    running.current = false;
  }, [collectionId]);

  const upload = useCallback(
    (files: FileList | File[]) => {
      const added: Item[] = [];
      for (const file of Array.from(files)) {
        const key = `${file.name}-${file.size}-${Math.random()}`;
        if (!TYPES[file.type]) {
          added.push({ key, name: file.name, status: "error", message: "Type not supported" });
        } else if (file.size > MAX) {
          added.push({ key, name: file.name, status: "error", message: "Larger than 50 MB" });
        } else {
          added.push({ key, name: file.name, status: "waiting" });
          queue.current.push({ key, file });
        }
      }
      setItems((list) => [...list, ...added]);
      void drain();
    },
    [drain],
  );

  const panel =
    items.length > 0 ? (
      <UploadPanel items={items} onClear={() => setItems((l) => l.filter((i) => i.status === "waiting" || i.status === "uploading"))} onOpen={onOpen} />
    ) : null;

  return { upload, panel };
}

function UploadPanel({ items, onClear, onOpen }: { items: Item[]; onClear: () => void; onOpen: (id: string) => void }) {
  const busy = items.some((i) => i.status === "waiting" || i.status === "uploading");
  const done = items.filter((i) => i.status === "done" || i.status === "duplicate").length;
  return (
    <div className="fixed bottom-4 right-4 z-40 w-80 overflow-hidden rounded-lg border border-border bg-surface shadow-lg" role="status">
      <div className="flex items-center justify-between border-b border-border px-3 py-2 text-sm font-medium">
        {busy ? `Uploading ${done + 1} of ${items.length}…` : `${done} of ${items.length} uploaded`}
        {!busy && (
          <button onClick={onClear} className="rounded p-0.5 text-subtle hover:bg-secondary" aria-label="Close upload list">
            <X className="h-4 w-4" />
          </button>
        )}
      </div>
      <ul className="max-h-64 overflow-y-auto text-xs">
        {items.map((i) => (
          <li key={i.key} className="flex items-center gap-2 px-3 py-1.5">
            {i.status === "uploading" || i.status === "waiting" ? (
              <Loader2 className={`h-3.5 w-3.5 shrink-0 ${i.status === "uploading" ? "animate-spin text-primary" : "text-subtle"}`} />
            ) : i.status === "error" ? (
              <XCircle className="h-3.5 w-3.5 shrink-0 text-destructive" />
            ) : i.status === "duplicate" ? (
              <Copy className="h-3.5 w-3.5 shrink-0 text-amber-600" />
            ) : (
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
            )}
            {i.fileId ? (
              <button onClick={() => onOpen(i.fileId!)} className="min-w-0 truncate text-left hover:underline" title={i.name}>
                {i.name}
              </button>
            ) : (
              <span className="min-w-0 truncate" title={i.name}>
                {i.name}
              </span>
            )}
            <span className="ml-auto shrink-0 text-subtle">
              {i.status === "error" ? i.message : i.status === "duplicate" ? "already in library" : ""}
            </span>
          </li>
        ))}
      </ul>
      {!busy && done > 0 && (
        <p className="border-t border-border px-3 py-2 text-[11px] text-muted">
          Text is being read in the background; new files become searchable by content in a minute or two.
        </p>
      )}
    </div>
  );
}

/** Full-area drop target that appears while files are dragged over the window. */
export function DropZone({ onFiles, label }: { onFiles: (files: FileList) => void; label: string }) {
  const [over, setOver] = useState(false);
  const depth = useRef(0);
  useEffect(() => {
    const hasFiles = (e: DragEvent) => Array.from(e.dataTransfer?.types ?? []).includes("Files");
    const enter = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      depth.current++;
      setOver(true);
    };
    const leave = () => {
      depth.current = Math.max(0, depth.current - 1);
      if (depth.current === 0) setOver(false);
    };
    const overFn = (e: DragEvent) => hasFiles(e) && e.preventDefault();
    const drop = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      depth.current = 0;
      setOver(false);
      if (e.dataTransfer?.files.length) onFiles(e.dataTransfer.files);
    };
    window.addEventListener("dragenter", enter);
    window.addEventListener("dragleave", leave);
    window.addEventListener("dragover", overFn);
    window.addEventListener("drop", drop);
    return () => {
      window.removeEventListener("dragenter", enter);
      window.removeEventListener("dragleave", leave);
      window.removeEventListener("dragover", overFn);
      window.removeEventListener("drop", drop);
    };
  }, [onFiles]);
  if (!over) return null;
  return (
    <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-primary/10 p-8">
      <div className="flex flex-col items-center gap-2 rounded-xl border-2 border-dashed border-primary bg-surface px-10 py-8 text-center shadow-lg">
        <Upload className="h-8 w-8 text-primary" aria-hidden />
        <p className="text-base font-semibold">Drop to upload</p>
        <p className="max-w-sm text-sm text-muted">{label}</p>
      </div>
    </div>
  );
}
