"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ChevronRight, Download, Folder, FolderMinus, Loader2, Lock, MoreVertical, Search, SlidersHorizontal, X } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useAuth } from "@/app/contexts/AuthContext";
import { norm } from "@/lib/library/rules";
import { CollectionDialog, type CollectionDialogState } from "./components/CollectionDialogs";
import { useQuery } from "@/lib/data/hooks";
import { api } from "@/lib/api";
import { Sidebar } from "./components/Sidebar";
import { AppShell } from "./components/AppShell";
import { Preview } from "./components/Preview";
import { FileTypeIcon, Snippet, TagChip, fmtSize } from "./components/bits";
import { CollectionPicker, TagPicker, type FacetCollection } from "./components/Pickers";
import { TooltipProvider } from "@/components/ui/tooltip";
import { downloadZip, useLibraryEdit } from "./components/useLibraryEdit";
import { ACCEPT, DropZone, useUploader } from "./components/Uploader";
import { LIBRARY_NEW_COLLECTION_EVENT, LIBRARY_UPLOAD_EVENT } from "./components/CommandPalette";

type SearchResult = Awaited<ReturnType<typeof api.library.searchLibrary>>;
type Hit = SearchResult["hits"][number];

export default function LibraryPage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-subtle">Loading…</div>}>
      <Library />
    </Suspense>
  );
}

/** URL is the single source of truth for the view: ?q= &tag= (repeatable) &year= &in= &file= &page= */
function useLibraryParams() {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const state = {
    q: params.get("q") ?? "",
    tags: params.getAll("tag"),
    year: params.get("year") ? Number(params.get("year")) : undefined,
    collection: params.get("in"),
    file: params.get("file"),
    page: Number(params.get("page") ?? 1) || 1,
  };
  const update = useCallback(
    (patch: Record<string, string | string[] | null | undefined>) => {
      const next = new URLSearchParams(params.toString());
      for (const [k, v] of Object.entries(patch)) {
        next.delete(k);
        if (Array.isArray(v)) v.forEach((x) => next.append(k, x));
        else if (v) next.set(k, v);
      }
      const qs = next.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    },
    [params, router, pathname],
  );
  return { ...state, update };
}

function Library() {
  const { q, tags, year, collection, file, page, update } = useLibraryParams();
  const [input, setInput] = useState(q);
  const inputRef = useRef<HTMLInputElement>(null);
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const edit = useLibraryEdit();
  const toggleChecked = (id: string) =>
    setChecked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const listRef = useRef<HTMLUListElement>(null);

  // Debounce typing into the URL.
  useEffect(() => {
    if (input === q) return;
    const t = setTimeout(() => update({ q: input || null, file: null, page: null }), 250);
    return () => clearTimeout(t);
  }, [input, q, update]);

  // Browsing (no search/filters) shows a folder's own contents like Drive; searching looks through everything below.
  const browsing = !q && tags.length === 0 && !year;
  const args = useMemo(
    () =>
      browsing
        ? collection
          ? { collectionId: collection, direct: true, limit: 200 }
          : { unfiled: true, limit: 200 }
        : { q, tags, year, collectionId: collection ?? undefined, limit: 100 },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [browsing, q, tags.join("|"), year, collection],
  );
  const result = useQuery(api.library.searchLibrary, args);
  const facets = useQuery(api.library.libraryFacets);

  // Keep showing the previous results while a new search runs (no flicker).
  const lastRef = useRef<SearchResult | undefined>(undefined);
  if (result) lastRef.current = result;
  const shown = result ?? lastRef.current;
  const loading = result === undefined;

  const tagInfo = useMemo(() => new Map((facets?.tags ?? []).map((t) => [t.slug, t])), [facets]);
  const collectionName = facets?.collections.find((c) => c.id === collection)?.name;
  // Breadcrumb: Library › parent › … › current collection
  const crumbs = useMemo(() => {
    const byId = new Map((facets?.collections ?? []).map((c) => [c.id, c]));
    const out: { id: string; name: string }[] = [];
    let c = collection ? byId.get(collection) : undefined;
    for (let guard = 0; c && guard < 20; guard++) {
      out.unshift({ id: c.id, name: c.name });
      c = c.parentId ? byId.get(c.parentId) : undefined;
    }
    return out;
  }, [facets, collection]);
  const hits = useMemo(() => shown?.hits ?? [], [shown]);
  const selectedIndex = hits.findIndex((h) => h.id === file);
  const selected = selectedIndex >= 0 ? hits[selectedIndex] : undefined;

  const select = useCallback((h: Hit) => update({ file: h.id, page: String(h.page ?? 1) }), [update]);
  const toggleTag = (slug: string) =>
    update({
      tag: tags.includes(slug) ? tags.filter((t) => t !== slug) : [...tags, slug],
      file: null,
      page: null,
    });
  const setCollection = (id: string | null) => update({ in: id, file: null, page: null });
  const hasFilters = tags.length > 0 || !!year;
  const { user } = useAuth();
  const [dialog, setDialog] = useState<CollectionDialogState>(null);
  useEffect(() => {
    const open = () => setDialog({ mode: "new", parentId: collection, parentName: collectionName });
    window.addEventListener(LIBRARY_NEW_COLLECTION_EVENT, open);
    return () => window.removeEventListener(LIBRARY_NEW_COLLECTION_EVENT, open);
  }, [collection, collectionName]);

  // Folders shown above the files: the current folder's sub-folders, or matching folder names when searching.
  const folders = useMemo(() => {
    const all = facets?.collections ?? [];
    const sort = (list: FacetCollection[]) =>
      [...list].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
    if (browsing) return sort(all.filter((c) => c.parentId === (collection ?? null)));
    if (!q) return [];
    const words = norm(q).split(" ").filter((w) => w && !w.includes(":"));
    if (!words.length) return [];
    const byId = new Map(all.map((c) => [c.id, c]));
    const inside = (c: FacetCollection) => {
      if (!collection) return true;
      for (let p = c.parentId ? byId.get(c.parentId) : undefined, g = 0; p && g < 20; g++) {
        if (p.id === collection) return true;
        p = p.parentId ? byId.get(p.parentId) : undefined;
      }
      return false;
    };
    return sort(all.filter((c) => inside(c) && words.every((w) => norm(c.name).includes(w)))).slice(0, 20);
  }, [facets, browsing, collection, q]);
  const openFolder = (id: string) => {
    setInput("");
    setChecked(new Set());
    update({ in: id, q: null, tag: null, year: null, file: null, page: null });
  };
  const canEdit = (c: FacetCollection) => user?.role === "admin" || (!!user && c.createdBy === user._id);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const openFile = useCallback((id: string) => update({ file: id, page: "1" }), [update]);
  const uploader = useUploader(collection, openFile);
  useEffect(() => {
    const pick = () => fileInputRef.current?.click();
    window.addEventListener(LIBRARY_UPLOAD_EVENT, pick);
    return () => window.removeEventListener(LIBRARY_UPLOAD_EVENT, pick);
  }, []);
  const dropLabel = collection
    ? `Files are added to the library and to “${collectionName ?? "this folder"}”.`
    : "Files are added to the library. Duplicates are detected automatically.";

  // Keyboard: "/" focuses search, ↑/↓ move through results, Enter opens, Esc closes the preview.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = e.target instanceof HTMLElement && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName);
      if (e.key === "/" && !typing) {
        e.preventDefault();
        inputRef.current?.focus();
        return;
      }
      if ((e.key === "ArrowDown" || e.key === "ArrowUp") && hits.length) {
        if (typing && e.target !== inputRef.current) return;
        e.preventDefault();
        const i =
          selectedIndex < 0
            ? 0
            : Math.min(hits.length - 1, Math.max(0, selectedIndex + (e.key === "ArrowDown" ? 1 : -1)));
        select(hits[i]);
        listRef.current?.querySelectorAll("li")[i]?.scrollIntoView({ block: "nearest" });
      } else if (e.key === "Enter" && selected && !typing) {
        window.open(selected.url, "_blank", "noopener");
      } else if (e.key === "Escape" && file) {
        update({ file: null, page: null });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [hits, selectedIndex, selected, file, select, update]);

  const iconBtn =
    "inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-sm text-foreground hover:bg-[#dde3ea] focus-visible:outline-2 focus-visible:outline-primary";

  const search = (
    <label className="group relative block">
      <span className="sr-only">Search the library</span>
      <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-muted" aria-hidden />
      <input
        ref={inputRef}
        value={input}
        onChange={(e) => setInput(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape" && input) {
            e.stopPropagation();
            setInput("");
          }
        }}
        placeholder="Search in library"
        className="h-12 w-full rounded-full bg-secondary pl-12 pr-24 text-base text-foreground outline-none placeholder:text-muted focus:bg-surface focus:shadow-[0_1px_3px_rgba(0,0,0,0.3),0_4px_8px_3px_rgba(0,0,0,0.15)]"
        autoFocus
      />
      <span className="absolute right-4 top-1/2 flex -translate-y-1/2 items-center gap-2 text-muted">
        {loading && <Loader2 className="h-4 w-4 animate-spin" aria-label="Searching" />}
        {input ? (
          <button type="button" onClick={() => setInput("")} className="rounded-full p-1 hover:bg-hover" aria-label="Clear search">
            <X className="h-5 w-5" />
          </button>
        ) : (
          <span title="Try tag:skp or year:2025" className="flex items-center gap-2">
            <SlidersHorizontal className="h-5 w-5" aria-hidden />
          </span>
        )}
      </span>
    </label>
  );

  const details = file ? (
    <Preview
      id={file}
      page={page}
      matchPages={selected?.pages ?? []}
      words={shown?.terms ?? []}
      onPage={(p) => update({ page: String(p) })}
      onClose={() => update({ file: null, page: null })}
      onTag={toggleTag}
      onCollection={(id) => setCollection(id)}
      allTags={facets?.tags ?? []}
      allCollections={facets?.collections}
    />
  ) : null;

  return (
    <TooltipProvider>
      <AppShell
        search={search}
        details={details}
        sidebar={
          <Sidebar facets={facets} activeTags={tags} onTag={toggleTag} />
        }
      >
        {/* Title / breadcrumb */}
        <div className="px-6 pt-4">
          <nav className="flex min-w-0 items-center gap-1 text-[22px] text-foreground" aria-label="Breadcrumb">
            <button
              type="button"
              onClick={() => setCollection(null)}
              className={`shrink-0 rounded-full px-2 py-0.5 ${crumbs.length ? "text-muted hover:bg-hover" : ""}`}
            >
              {q ? "Search results" : "Library"}
            </button>
            {crumbs.map((c, i) => (
              <span key={c.id} className="flex min-w-0 items-center gap-1">
                <ChevronRight className="h-5 w-5 shrink-0 text-muted" aria-hidden />
                <button
                  type="button"
                  onClick={() => setCollection(c.id)}
                  className={`truncate rounded-full px-2 py-0.5 ${i < crumbs.length - 1 ? "text-muted hover:bg-hover" : ""}`}
                  title={c.name}
                >
                  {c.name}
                </button>
              </span>
            ))}
          </nav>
        </div>

        {/* Filter chips or the selection toolbar (same slot, like Drive) */}
        <div className="px-4 pb-2 pt-3">
          {checked.size > 0 ? (
            <div className="flex h-12 flex-wrap items-center gap-1 rounded-full bg-secondary px-2" role="toolbar" aria-label="Selected files">
              <button
                type="button"
                onClick={() => setChecked(new Set())}
                className="rounded-full p-2 hover:bg-[#dde3ea]"
                aria-label="Clear selection"
              >
                <X className="h-5 w-5" />
              </button>
              <span className="mr-3 text-sm">{checked.size} selected</span>
              <TagPicker tags={facets?.tags ?? []} onPick={(name) => edit.addTag([...checked], name)} className={iconBtn} />
              <CollectionPicker
                collections={facets?.collections}
                onPick={(cid) => edit.addToCollection([...checked], cid)}
                onCreate={(name) => edit.createAndAdd([...checked], name)}
                className={iconBtn}
              />
              <button type="button" onClick={() => downloadZip([...checked])} className={iconBtn}>
                <Download className="h-4 w-4" aria-hidden /> Download
              </button>
              {collection && (
                <button
                  type="button"
                  onClick={async () => {
                    const r = await edit.removeFromCollection([...checked], collection, collectionName ?? "folder");
                    if (r) setChecked(new Set());
                  }}
                  className={iconBtn}
                >
                  <FolderMinus className="h-4 w-4" aria-hidden /> Remove from “{collectionName}”
                </button>
              )}
            </div>
          ) : (
            <div className="flex min-h-12 flex-wrap items-center gap-2 px-2">
              {year && <FilterChip label={`Year ${year}`} onRemove={() => update({ year: null })} />}
              {tags.map((slug) => (
                <FilterChip key={slug} label={tagInfo.get(slug)?.name ?? slug} onRemove={() => toggleTag(slug)} />
              ))}
              {hasFilters && (
                <button
                  onClick={() => update({ tag: null, year: null, file: null, page: null })}
                  className="rounded-full px-3 py-1.5 text-sm font-medium text-primary hover:bg-primary-soft/50"
                >
                  Clear filters
                </button>
              )}
              {browsing && (
                <span className="text-sm text-subtle">
                  {collection
                    ? "Search here to look through this folder and everything inside it. Drop files to upload into it."
                    : "Type to search names, folders, tags and the text inside files. Drop files anywhere to upload."}
                </span>
              )}
              <span className="ml-auto text-sm text-subtle" aria-live="polite">
                {shown
                  ? [
                      folders.length ? `${folders.length} ${folders.length === 1 ? "folder" : "folders"}` : "",
                      hits.length || !folders.length
                        ? `${hits.length >= 100 ? `${hits.length}+` : hits.length} ${hits.length === 1 ? "file" : "files"}`
                        : "",
                    ]
                      .filter(Boolean)
                      .join(" · ")
                  : ""}
              </span>
            </div>
          )}
        </div>

        {/* File list */}
        <div className="min-h-0 flex-1 overflow-y-auto px-4">
          {shown && hits.length === 0 && folders.length === 0 && (
            <div className="py-20 text-center">
              {browsing ? (
                <>
                  <p className="text-lg text-foreground">{collection ? "This folder is empty" : "No files yet"}</p>
                  <p className="mt-1 text-sm text-muted">Drop files here, or use + New.</p>
                </>
              ) : (
                <>
                  <p className="text-lg text-foreground">No files found</p>
                  <p className="mt-1 text-sm text-muted">Try fewer words{hasFilters ? " or clear the filters" : ""}.</p>
                </>
              )}
            </div>
          )}
          {(hits.length > 0 || folders.length > 0) && (
            <div className={`sticky top-0 z-10 grid ${file ? GRID_COMPACT : GRID} items-center gap-3 border-b border-border bg-surface px-2 py-2 text-sm font-medium text-foreground`}>
              <input
                type="checkbox"
                className="h-4 w-4 accent-primary"
                checked={hits.length > 0 && hits.every((h) => checked.has(h.id))}
                disabled={hits.length === 0}
                onChange={(e) =>
                  setChecked((prev) => {
                    const next = new Set(prev);
                    hits.forEach((h) => (e.target.checked ? next.add(h.id) : next.delete(h.id)));
                    return next;
                  })
                }
                aria-label="Select all results"
              />
              <span>Name</span>
              {!file && <span className="hidden lg:block">Location</span>}
              {!file && <span className="hidden md:block">Added</span>}
              <span className="text-right">Size</span>
            </div>
          )}
          {folders.length > 0 && (
            <ul aria-label="Folders">
              {folders.map((c) => (
                <FolderRow
                  key={c.id}
                  folder={c}
                  compact={!!file}
                  location={!browsing ? facets?.collections.find((p) => p.id === c.parentId)?.name : undefined}
                  canEdit={canEdit(c)}
                  onOpen={() => openFolder(c.id)}
                  onDialog={setDialog}
                />
              ))}
            </ul>
          )}
          <ul ref={listRef} aria-label="Results">
            {hits.map((h) => (
              <ResultRow
                key={h.id}
                hit={h}
                selected={h.id === file}
                checked={checked.has(h.id)}
                anyChecked={checked.size > 0}
                compact={!!file}
                showLocation={!browsing}
                onCheck={() => toggleChecked(h.id)}
                onSelect={() => select(h)}
                onTag={toggleTag}
              />
            ))}
          </ul>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept={ACCEPT}
          className="hidden"
          onChange={(e) => {
            if (e.target.files?.length) uploader.upload(e.target.files);
            e.target.value = "";
          }}
        />
        <DropZone onFiles={uploader.upload} label={dropLabel} />
        <CollectionDialog
          state={dialog}
          onClose={() => setDialog(null)}
          onSubmit={async (value) => {
            if (!dialog) return;
            if (dialog.mode === "new") {
              await edit.createCollection(value, dialog.parentId);
            } else if (dialog.mode === "rename") {
              await edit.renameCollection(dialog.id, value);
            } else {
              const r = await edit.deleteCollection(dialog.id, dialog.name);
              if (r && collection === dialog.id) setCollection(null);
            }
          }}
        />
        {uploader.panel}
      </AppShell>
    </TooltipProvider>
  );
}

const GRID = "grid-cols-[28px_minmax(0,1fr)_200px_110px_90px]";
const GRID_COMPACT = "grid-cols-[28px_minmax(0,1fr)_80px]";

function FolderRow({
  folder,
  compact,
  location,
  canEdit,
  onOpen,
  onDialog,
}: {
  folder: FacetCollection;
  compact: boolean;
  location?: string;
  canEdit: boolean;
  onOpen: () => void;
  onDialog: (s: CollectionDialogState) => void;
}) {
  return (
    <li
      className={`group grid cursor-pointer ${compact ? GRID_COMPACT : GRID} items-center gap-3 border-b border-border px-2 py-2.5 hover:bg-hover`}
      onClick={onOpen}
      onKeyDown={(e) => e.key === "Enter" && onOpen()}
      tabIndex={0}
      role="link"
      aria-label={`Open folder ${folder.name}`}
    >
      <span />
      <div className="flex min-w-0 items-center gap-3">
        <Folder className="h-5 w-5 shrink-0 fill-[#444746] text-[#444746]" aria-hidden />
        <span className="truncate text-sm font-medium" title={folder.name}>
          {folder.name}
        </span>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              onClick={(e) => e.stopPropagation()}
              className="ml-auto shrink-0 rounded-full p-1.5 text-muted opacity-0 hover:bg-[#dde3ea] focus:opacity-100 group-hover:opacity-100 data-[state=open]:opacity-100"
              aria-label={`Actions for ${folder.name}`}
            >
              <MoreVertical className="h-4 w-4" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" onClick={(e) => e.stopPropagation()}>
            <DropdownMenuItem onSelect={onOpen}>Open</DropdownMenuItem>
            <DropdownMenuItem onSelect={() => onDialog({ mode: "new", parentId: folder.id, parentName: folder.name })}>
              New folder inside
            </DropdownMenuItem>
            {canEdit && (
              <>
                <DropdownMenuItem onSelect={() => onDialog({ mode: "rename", id: folder.id, name: folder.name })}>
                  Rename
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  className="text-destructive focus:text-destructive"
                  onSelect={() => onDialog({ mode: "delete", id: folder.id, name: folder.name, files: folder.files })}
                >
                  Delete…
                </DropdownMenuItem>
              </>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      {!compact && <span className="hidden truncate text-sm text-muted lg:block">{location ?? ""}</span>}
      {!compact && <span className="hidden text-sm text-muted md:block">—</span>}
      <span className="text-right text-sm text-muted">
        {folder.files} {folder.files === 1 ? "file" : "files"}
      </span>
    </li>
  );
}

function FilterChip({ label, onRemove }: { label: string; onRemove: () => void }) {
  return (
    <button
      type="button"
      onClick={onRemove}
      className="inline-flex h-8 items-center gap-2 rounded-lg bg-accent pl-3 pr-2 text-sm font-medium text-accent-foreground hover:brightness-95"
      aria-label={`Remove filter ${label}`}
    >
      {label}
      <X className="h-4 w-4" aria-hidden />
    </button>
  );
}

const dateFmt = new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", year: "numeric" });

function ResultRow({
  hit,
  selected,
  checked,
  anyChecked,
  compact,
  showLocation,
  onCheck,
  onSelect,
  onTag,
}: {
  hit: Hit;
  selected: boolean;
  checked: boolean;
  anyChecked: boolean;
  compact: boolean;
  showLocation: boolean;
  onCheck: () => void;
  onSelect: () => void;
  onTag: (slug: string) => void;
}) {
  const folder = hit.paths[0]?.split(" / ").pop();
  const active = selected || checked;
  return (
    <li
      className={`group grid cursor-pointer ${compact ? GRID_COMPACT : GRID} items-start gap-3 border-b border-border px-2 py-2.5 ${
        active ? "bg-accent" : "hover:bg-hover"
      }`}
      onClick={onSelect}
      onDoubleClick={() => window.open(hit.url, "_blank", "noopener")}
      aria-current={selected ? "true" : undefined}
    >
      <input
        type="checkbox"
        checked={checked}
        onChange={onCheck}
        onClick={(e) => e.stopPropagation()}
        className={`mt-0.5 h-4 w-4 accent-primary ${checked || anyChecked ? "" : "opacity-0 focus:opacity-100 group-hover:opacity-100"}`}
        aria-label={`Select ${hit.name}`}
      />
      <div className="min-w-0">
        <div className="flex min-w-0 items-center gap-3">
          <FileTypeIcon mime={hit.mime} name={hit.name} className="h-5 w-5 shrink-0" />
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onSelect();
            }}
            className="min-w-0 truncate text-left text-sm font-medium text-foreground focus:underline focus:outline-none"
            title={hit.name}
          >
            {hit.name}
          </button>
          {hit.restricted && <Lock className="h-3.5 w-3.5 shrink-0 text-muted" aria-label="Restricted: admins only" />}
          {hit.status !== "indexed" && (
            <span className="shrink-0 rounded-full bg-secondary px-2 py-0.5 text-[11px] text-muted">reading text…</span>
          )}
        </div>
        {(hit.snippet || hit.summary || hit.tags.length > 0) && (
          <div className="ml-8 mt-1 space-y-1">
            {hit.snippet && (
              <p className="line-clamp-2 text-xs leading-relaxed text-muted">
                <span className="mr-1 rounded bg-secondary px-1 font-mono text-[10px]">p.{hit.page}</span>
                <Snippet text={hit.snippet} />
                {hit.pages.length > 1 && <span className="ml-1 text-subtle">(+{hit.pages.length - 1} more pages)</span>}
              </p>
            )}
            {!hit.snippet && hit.summary && (
              <p className="truncate text-xs text-muted" title={hit.summary}>
                {hit.summary}
              </p>
            )}
            {hit.tags.length > 0 && (
              <div className="flex flex-wrap gap-1" onClick={(e) => e.stopPropagation()}>
                {hit.tags.slice(0, 5).map((t) => (
                  <TagChip key={t.slug} name={t.name} category={t.category} onClick={() => onTag(t.slug)} />
                ))}
              </div>
            )}
          </div>
        )}
      </div>
      {!compact && (
        <span className="hidden min-w-0 items-center gap-1.5 truncate text-sm text-muted lg:flex" title={hit.paths.join("\n")}>
          {showLocation && folder}
          {showLocation && hit.paths.length > 1 && (
            <span className="shrink-0 text-xs text-subtle">+{hit.paths.length - 1}</span>
          )}
        </span>
      )}
      {!compact && <span className="hidden text-sm text-muted md:block">{dateFmt.format(hit.createdAt)}</span>}
      <span className="text-right text-sm text-muted">{fmtSize(hit.size)}</span>
    </li>
  );
}
