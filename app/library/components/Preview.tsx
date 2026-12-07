"use client";

import { useState } from "react";
import { ChevronLeft, ChevronRight, Download, ExternalLink, FolderTree, Lock, Pencil, ScanText, Sparkles, X } from "lucide-react";
import { useQuery } from "@/lib/data/hooks";
import { api } from "@/lib/api";
import { FileTypeIcon, Highlighted, TagChip, fmtSize } from "./bits";
import { CollectionPicker, TagPicker, type FacetCollection, type FacetTag } from "./Pickers";
import { useLibraryEdit } from "./useLibraryEdit";

export function Preview({
  id,
  page,
  matchPages,
  words,
  onPage,
  onClose,
  onTag,
  onCollection,
  allTags,
  allCollections,
}: {
  allTags: FacetTag[];
  allCollections: FacetCollection[] | undefined;
  id: string;
  page: number;
  matchPages: number[];
  words: string[];
  onPage: (p: number) => void;
  onClose: () => void;
  onTag: (slug: string) => void;
  onCollection: (id: string) => void;
}) {
  const file = useQuery(api.library.getLibraryFile, { id });
  const pageText = useQuery(api.library.getLibraryPage, { id, page });
  const isPdf = file?.mime === "application/pdf";
  const isImage = file?.mime.startsWith("image/");
  const [tab, setTab] = useState<"view" | "text">("view");
  const edit = useLibraryEdit();
  const showTab = isPdf || isImage ? tab : "text";
  const pageCount = file?.pageCount ?? null;

  if (file === undefined) {
    return <Shell onClose={onClose}><p className="p-4 text-sm text-subtle">Loading…</p></Shell>;
  }
  if (file === null) {
    return <Shell onClose={onClose}><p className="p-4 text-sm text-subtle">This file no longer exists.</p></Shell>;
  }

  const idx = matchPages.indexOf(page);

  return (
    <Shell onClose={onClose}>
      <div className="border-b border-border px-4 pb-3 pt-1">
        <div className="flex items-start gap-2">
          <FileTypeIcon mime={file.mime} name={file.name} className="mt-0.5 h-5 w-5 shrink-0" />
          <h2 className="min-w-0 break-words pr-10 text-base font-medium leading-snug">
            {file.restricted && (
              <Lock className="mr-1 inline h-3.5 w-3.5 -translate-y-px text-muted" aria-label="Restricted: only admins can see this file" />
            )}
            {file.name}
          </h2>
        </div>
        <Description
          key={file._id}
          summary={file.summary}
          source={file.summarySource}
          onSave={(text) => edit.updateSummary(id, text)}
        />
        <div className="mt-2 flex flex-wrap gap-2">
          <a
            href={file.url}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-sm font-medium text-white hover:bg-[#0842a0]"
          >
            <ExternalLink className="h-3.5 w-3.5" aria-hidden /> Open
          </a>
          <a
            href={`${file.url}?download`}
            className="inline-flex items-center gap-1.5 rounded-full border border-input px-4 py-2 text-sm font-medium text-primary hover:bg-hover"
          >
            <Download className="h-3.5 w-3.5" aria-hidden /> Download
          </a>
        </div>
      </div>

      {(isPdf || isImage) && (
        <div className="flex items-center gap-1 border-b border-border px-3" role="tablist">
          {(["view", "text"] as const).map((t) => (
            <button
              key={t}
              role="tab"
              aria-selected={showTab === t}
              onClick={() => setTab(t)}
              className={`relative px-4 py-2.5 text-sm font-medium ${showTab === t ? "text-primary after:absolute after:inset-x-3 after:bottom-0 after:h-[3px] after:rounded-t-full after:bg-primary" : "text-muted hover:bg-hover"}`}
            >
              {t === "view" ? "Preview" : "Text"}
            </button>
          ))}
        </div>
      )}

      {pageCount && pageCount > 1 && (
        <div className="flex flex-wrap items-center gap-1 border-b border-border px-3 py-1.5 text-xs">
          <button
            onClick={() => onPage(Math.max(1, page - 1))}
            disabled={page <= 1}
            className="rounded p-1 hover:bg-secondary disabled:opacity-40"
            aria-label="Previous page"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </button>
          <span className="tabular-nums">
            Page {page} / {pageCount}
          </span>
          <button
            onClick={() => onPage(Math.min(pageCount, page + 1))}
            disabled={page >= pageCount}
            className="rounded p-1 hover:bg-secondary disabled:opacity-40"
            aria-label="Next page"
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
          {matchPages.length > 0 && (
            <span className="ml-2 flex flex-wrap items-center gap-1 text-subtle">
              Matches:
              {matchPages.slice(0, 12).map((p) => (
                <button
                  key={p}
                  onClick={() => onPage(p)}
                  className={`rounded px-1.5 py-0.5 tabular-nums ${p === page ? "bg-highlight font-semibold text-foreground" : "hover:bg-secondary"}`}
                >
                  {p}
                </button>
              ))}
              {matchPages.length > 12 && <span>+{matchPages.length - 12}</span>}
              {idx >= 0 && idx < matchPages.length - 1 && (
                <button onClick={() => onPage(matchPages[idx + 1])} className="text-primary hover:underline">
                  next
                </button>
              )}
            </span>
          )}
        </div>
      )}

      <div className="min-h-0 flex-1 overflow-y-auto">
        {showTab === "view" && isPdf && (
          <iframe
            key={`${id}-${page}`}
            src={`${file.url}#page=${page}&view=FitH`}
            title={`Preview of ${file.name}`}
            className="h-[70vh] w-full border-0 bg-zinc-100"
          />
        )}
        {showTab === "view" && isImage && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={file.url} alt={file.name} className="w-full bg-zinc-100 object-contain" />
        )}
        {showTab === "text" && (
          <div className="p-4">
            {pageText === undefined ? (
              <p className="text-sm text-subtle">Loading…</p>
            ) : pageText === null ? (
              <p className="text-sm text-subtle">
                {file.status === "indexed" ? "No text on this page." : "Text has not been extracted yet."}
              </p>
            ) : (
              <>
                {pageText.ocr && (
                  <p className="mb-2 inline-flex items-center gap-1 rounded bg-secondary px-1.5 py-0.5 text-[11px] text-muted">
                    <ScanText className="h-3 w-3" aria-hidden /> Read by OCR, may contain errors
                  </p>
                )}
                <pre className="whitespace-pre-wrap break-words font-sans text-xs leading-relaxed text-foreground">
                  <Highlighted text={pageText.text} words={words} />
                </pre>
              </>
            )}
          </div>
        )}

        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 border-t border-border px-4 py-3 text-xs">
          {file.docNumber && (
            <>
              <dt className="text-subtle">Number</dt>
              <dd className="break-words font-mono text-[11px]">{file.docNumber}</dd>
            </>
          )}
          {file.docDate && (
            <>
              <dt className="text-subtle">Dated</dt>
              <dd>{fmtDate(file.docDate)}</dd>
            </>
          )}
          {file.restricted && (
            <>
              <dt className="text-subtle">Access</dt>
              <dd>Restricted: admins only</dd>
            </>
          )}
          <dt className="text-subtle">Size</dt>
          <dd>{fmtSize(file.size)}</dd>
          {file.pageCount != null && (
            <>
              <dt className="text-subtle">Pages</dt>
              <dd>{file.pageCount}</dd>
            </>
          )}
          <dt className="text-subtle">Text</dt>
          <dd>
            {file.status !== "indexed"
              ? file.status === "error"
                ? `Could not be read${file.error ? `: ${file.error}` : ""}`
                : "Waiting to be read"
              : file.textSource === "ocr"
                ? "Read by OCR"
                : file.textSource === "native"
                  ? "Text layer"
                  : "No text found"}
          </dd>
          {file.usedInAnswers > 0 && (
            <>
              <dt className="text-subtle">Evidence</dt>
              <dd>Used in {file.usedInAnswers} assessment answer{file.usedInAnswers === 1 ? "" : "s"}</dd>
            </>
          )}
        </dl>

        <div className="border-t border-border px-4 py-3">
          <h3 className="mb-2 text-sm font-medium text-foreground">Tags</h3>
          <div className="flex flex-wrap items-center gap-1">
            {file.tags.map((t) => (
              <span key={t.slug} className="group inline-flex items-center">
                <TagChip name={t.name} category={t.category} onClick={() => onTag(t.slug)} />
                {t.source === "agent" && (
                  <span title="Added by AI from the document text" className="ml-0.5 text-subtle">
                    <Sparkles className="h-2.5 w-2.5" aria-label="added by AI" />
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => edit.removeTag([id], t.slug, t.name)}
                  className="ml-0.5 rounded px-1 text-xs text-subtle opacity-0 hover:bg-secondary hover:text-destructive focus:opacity-100 group-hover:opacity-100"
                  aria-label={`Remove tag ${t.name}`}
                  title={t.source === "user" ? "Remove tag" : `Remove tag (added automatically from the ${t.source})`}
                >
                  ×
                </button>
              </span>
            ))}
            <TagPicker
              tags={allTags}
              exclude={file.tags.map((t) => t.slug)}
              onPick={(name) => edit.addTag([id], name)}
              label="Add"
              className="inline-flex items-center gap-1 rounded border border-dashed border-input px-1.5 py-0.5 text-[11px] text-muted hover:border-primary hover:text-primary"
            />
          </div>
        </div>

        <div className="border-t border-border px-4 py-3">
          <h3 className="mb-2 text-sm font-medium text-foreground">
            {file.collections.length
              ? `In ${file.collections.length} folder${file.collections.length === 1 ? "" : "s"}`
              : "Folders"}
          </h3>
          <ul className="space-y-1">
            {file.collections.map((c) => (
              <li key={c.id} className="group flex items-start gap-1">
                <button
                  onClick={() => onCollection(c.id)}
                  className="flex min-w-0 items-start gap-1.5 text-left text-xs text-primary hover:underline"
                >
                  <FolderTree className="mt-0.5 h-3 w-3 shrink-0" aria-hidden />
                  {c.path}
                </button>
                <button
                  type="button"
                  onClick={() => edit.removeFromCollection([id], c.id, c.path.split(" / ").pop() ?? "")}
                  className="ml-auto shrink-0 rounded px-1 text-xs text-subtle opacity-0 hover:bg-secondary hover:text-destructive focus:opacity-100 group-hover:opacity-100"
                  aria-label={`Remove from ${c.path}`}
                  title="Remove from this folder (the file stays in the library)"
                >
                  ×
                </button>
              </li>
            ))}
          </ul>
          <div className="mt-2">
            <CollectionPicker
              collections={allCollections}
              exclude={file.collections.map((c) => c.id)}
              onPick={(cid) => edit.addToCollection([id], cid)}
              onCreate={(name) => edit.createAndAdd([id], name)}
            />
          </div>
        </div>

        {file.sources.length > 1 && (
          <div className="border-t border-border px-4 py-3">
            <h3 className="mb-1 text-sm font-medium text-foreground">Stored once</h3>
            <p className="mb-1.5 text-xs text-muted">
              The same file was found in {file.sources.length} places on Drive and is kept only once.
            </p>
            <ul className="space-y-1 font-mono text-[11px] text-muted">
              {file.sources.map((src, i) => (
                <li key={i} className="break-words">
                  {src.path} / {src.name}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </Shell>
  );
}

const fmtDate = (iso: string) =>
  new Date(`${iso}T00:00:00`).toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" });

/** The file's short description, with who wrote it and inline editing. */
function Description({
  summary,
  source,
  onSave,
}: {
  summary: string | null;
  source: string | null;
  onSave: (text: string) => Promise<unknown>;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(summary ?? "");
  const [saving, setSaving] = useState(false);

  if (editing) {
    return (
      <form
        className="mt-2"
        onSubmit={async (e) => {
          e.preventDefault();
          setSaving(true);
          const r = await onSave(draft);
          setSaving(false);
          if (r) setEditing(false);
        }}
      >
        <label htmlFor="file-description" className="sr-only">
          Description
        </label>
        <textarea
          id="file-description"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          rows={4}
          maxLength={1000}
          autoFocus
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              e.stopPropagation();
              setEditing(false);
              setDraft(summary ?? "");
            }
          }}
          className="w-full resize-y rounded-lg border border-input bg-surface px-2.5 py-2 text-sm leading-snug focus:outline-none focus:ring-2 focus:ring-primary"
          placeholder="What is this document, who is it about, and what is it for?"
        />
        <div className="mt-1.5 flex gap-2">
          <button
            type="submit"
            disabled={saving}
            className="rounded-full bg-primary px-3 py-1 text-xs font-medium text-white hover:bg-[#0842a0] disabled:opacity-60"
          >
            {saving ? "Saving…" : "Save"}
          </button>
          <button
            type="button"
            onClick={() => {
              setEditing(false);
              setDraft(summary ?? "");
            }}
            className="rounded-full px-3 py-1 text-xs font-medium text-muted hover:bg-hover"
          >
            Cancel
          </button>
        </div>
      </form>
    );
  }

  return (
    <div className="group mt-2">
      {summary ? (
        <p className="text-sm leading-snug text-foreground">
          {source === "agent" && (
            <span
              title="Written by AI from the document text. Check it before relying on it."
              className="mr-1.5 inline-flex -translate-y-px items-center gap-0.5 rounded bg-secondary px-1 py-px align-middle text-[10px] font-medium text-muted"
            >
              <Sparkles className="h-2.5 w-2.5" aria-hidden /> AI
            </span>
          )}
          {summary}
        </p>
      ) : (
        <p className="text-sm text-subtle">No description yet.</p>
      )}
      <button
        type="button"
        onClick={() => setEditing(true)}
        className="mt-1 inline-flex items-center gap-1 rounded px-1 py-0.5 text-xs text-primary hover:bg-hover"
      >
        <Pencil className="h-3 w-3" aria-hidden /> {summary ? "Edit description" : "Add description"}
      </button>
    </div>
  );
}

function Shell({ children, onClose }: { children: React.ReactNode; onClose: () => void }) {
  return (
    <aside
      className="relative flex w-[420px] shrink-0 flex-col overflow-hidden rounded-2xl bg-surface pt-3"
      aria-label="File details"
    >
      <button
        onClick={onClose}
        className="absolute right-3 top-3 z-10 rounded-full p-2 text-muted hover:bg-hover"
        aria-label="Close details"
      >
        <X className="h-5 w-5" />
      </button>
      {children}
    </aside>
  );
}
