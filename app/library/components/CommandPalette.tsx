"use client";

import { useEffect, useMemo, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { ClipboardList, FolderPlus, FolderTree, LayoutDashboard, Library, Settings, Tag, Upload } from "lucide-react";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandShortcut,
} from "@/components/ui/command";
import { useQuery } from "@/lib/data/hooks";
import { api } from "@/lib/api";
import { norm } from "@/lib/library/rules";
import { FileTypeIcon, Snippet, tagStyle } from "./bits";
import { useCollectionPaths } from "./Pickers";

/** Events the library page / sidebar listen for (dispatched inside the user's key/click, so file pickers may open). */
export const LIBRARY_UPLOAD_EVENT = "library:upload";
export const LIBRARY_NEW_COLLECTION_EVENT = "library:new-collection";
export const OPEN_PALETTE_EVENT = "library:palette";

const matches = (text: string, q: string) => {
  const t = norm(text);
  return norm(q)
    .split(" ")
    .filter(Boolean)
    .every((w) => t.includes(w));
};

export function CommandPalette({ isAdmin }: { isAdmin: boolean }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [debounced, setDebounced] = useState("");
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === "k" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    const openIt = () => setOpen(true);
    window.addEventListener("keydown", onKey);
    window.addEventListener(OPEN_PALETTE_EVENT, openIt);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener(OPEN_PALETTE_EVENT, openIt);
    };
  }, []);

  useEffect(() => {
    const t = setTimeout(() => setDebounced(q.trim()), 150);
    return () => clearTimeout(t);
  }, [q]);

  const files = useQuery(api.library.searchLibrary, open && debounced.length >= 2 ? { q: debounced, limit: 8 } : "skip");
  const facets = useQuery(api.library.libraryFacets, open ? undefined : "skip");
  const paths = useCollectionPaths(facets?.collections);

  const collections = useMemo(
    () => (q.trim() ? paths.filter((c) => matches(c.path, q)).slice(0, 6) : []),
    [paths, q],
  );
  const tags = useMemo(
    () => (q.trim() ? (facets?.tags ?? []).filter((t) => matches(t.name, q)).slice(0, 6) : []),
    [facets, q],
  );

  const actions = [
    { id: "upload", label: "Upload files", icon: Upload, hint: "drop files anywhere too" },
    { id: "new-collection", label: "New folder", icon: FolderPlus },
    { id: "go-library", label: "Go to Library", icon: Library },
    { id: "go-overview", label: "Go to Library overview", icon: LayoutDashboard },
    { id: "go-lke", label: "Go to Assessment", icon: ClipboardList },
    ...(isAdmin ? [{ id: "go-admin", label: "Go to Admin", icon: Settings }] : []),
  ].filter((a) => !q.trim() || matches(a.label, q));

  const close = () => {
    setOpen(false);
    setQ("");
  };
  const toLibrary = (params: Record<string, string>) => {
    close();
    router.push(`/library?${new URLSearchParams(params).toString()}`);
  };
  const runAction = (id: string) => {
    const onLibrary = pathname === "/library";
    if (id === "upload" || id === "new-collection") {
      if (onLibrary) {
        window.dispatchEvent(new Event(id === "upload" ? LIBRARY_UPLOAD_EVENT : LIBRARY_NEW_COLLECTION_EVENT));
        close();
      } else {
        toLibrary({});
      }
      return;
    }
    close();
    router.push({ "go-library": "/library", "go-overview": "/library/overview", "go-lke": "/lke", "go-admin": "/admin" }[id]!);
  };

  const loadingFiles = debounced.length >= 2 && files === undefined;

  return (
    <CommandDialog open={open} onOpenChange={(o) => (o ? setOpen(true) : close())}>
      <CommandInput placeholder="Find files, collections, tags or actions…" value={q} onValueChange={setQ} />
      <CommandList className="max-h-[60vh]">
        {!loadingFiles && <CommandEmpty>Nothing found for “{q}”.</CommandEmpty>}

        {files && files.hits.length > 0 && (
          <CommandGroup heading="Files">
            {files.hits.map((h) => (
              <CommandItem
                key={h.id}
                value={`file-${h.id}`}
                onSelect={() => toLibrary({ q: debounced, file: h.id, page: String(h.page ?? 1) })}
                className="items-start"
              >
                <FileTypeIcon mime={h.mime} name={h.name} className="mt-0.5 !h-4 !w-4 shrink-0" />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm">{h.name}</div>
                  {h.snippet ? (
                    <div className="line-clamp-1 text-xs text-muted">
                      <span className="mr-1 font-mono text-[10px]">p.{h.page}</span>
                      <Snippet text={h.snippet} />
                    </div>
                  ) : (
                    <div className="truncate text-xs text-subtle">{h.paths[0]}</div>
                  )}
                </div>
              </CommandItem>
            ))}
            <CommandItem value="all-results" onSelect={() => toLibrary({ q: debounced })}>
              <Library className="!h-4 !w-4" /> See all results for “{debounced}”
              <CommandShortcut>↵</CommandShortcut>
            </CommandItem>
          </CommandGroup>
        )}
        {loadingFiles && <div className="px-4 py-3 text-xs text-subtle">Searching files…</div>}

        {collections.length > 0 && (
          <CommandGroup heading="Folders">
            {collections.map((c) => (
              <CommandItem key={c.id} value={`col-${c.id}`} onSelect={() => toLibrary({ in: c.id })}>
                <FolderTree className="!h-4 !w-4 text-subtle" />
                <span className="truncate">{c.path}</span>
                <span className="ml-auto text-xs text-subtle">{c.files}</span>
              </CommandItem>
            ))}
          </CommandGroup>
        )}

        {tags.length > 0 && (
          <CommandGroup heading="Tags">
            {tags.map((t) => (
              <CommandItem key={t.slug} value={`tag-${t.slug}`} onSelect={() => toLibrary({ tag: t.slug })}>
                <Tag className="!h-4 !w-4 text-subtle" />
                <span className="rounded px-1.5 py-0.5 text-[11px] font-medium" style={tagStyle(t.category)}>
                  {t.name}
                </span>
                <span className="ml-auto text-xs text-subtle">{t.files} files</span>
              </CommandItem>
            ))}
          </CommandGroup>
        )}

        {actions.length > 0 && (
          <CommandGroup heading="Actions">
            {actions.map((a) => (
              <CommandItem key={a.id} value={`action-${a.id}`} onSelect={() => runAction(a.id)}>
                <a.icon className="!h-4 !w-4 text-subtle" />
                {a.label}
                {a.hint && <span className="ml-auto text-xs text-subtle">{a.hint}</span>}
              </CommandItem>
            ))}
          </CommandGroup>
        )}
      </CommandList>
      <div className="flex gap-3 border-t border-border px-3 py-2 text-[11px] text-subtle">
        <span>↑↓ move</span>
        <span>↵ open</span>
        <span>esc close</span>
        <span className="ml-auto">⌘K anywhere in the library</span>
      </div>
    </CommandDialog>
  );
}
