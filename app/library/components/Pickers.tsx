"use client";

import { useMemo, useState } from "react";
import { FolderPlus, FolderTree, Plus, Tag } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { CATEGORY_LABELS, tagStyle } from "./bits";

export type FacetTag = { slug: string; name: string; category: string; files: number };
export type FacetCollection = { id: string; name: string; parentId: string | null; createdBy: string | null; files: number };

/** Full "A / B / C" path for every collection. */
export function useCollectionPaths(collections: FacetCollection[] | undefined) {
  return useMemo(() => {
    const byId = new Map((collections ?? []).map((c) => [c.id, c]));
    const pathOf = (c: FacetCollection): string => {
      const parts = [c.name];
      let p = c.parentId ? byId.get(c.parentId) : undefined;
      for (let guard = 0; p && guard < 20; guard++) {
        parts.unshift(p.name);
        p = p.parentId ? byId.get(p.parentId) : undefined;
      }
      return parts.join(" / ");
    };
    return (collections ?? [])
      .map((c) => ({ ...c, path: pathOf(c) }))
      .sort((a, b) => a.path.localeCompare(b.path, undefined, { numeric: true }));
  }, [collections]);
}

const triggerCls =
  "inline-flex items-center gap-1 rounded-md border border-border bg-surface px-2 py-1 text-xs font-medium hover:bg-secondary";

export function TagPicker({
  tags,
  exclude = [],
  onPick,
  label = "Tag",
  className = triggerCls,
}: {
  tags: FacetTag[];
  exclude?: string[];
  onPick: (name: string) => void;
  label?: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const options = tags.filter((t) => !exclude.includes(t.slug));
  const exact = options.some((t) => t.name.toLowerCase() === q.trim().toLowerCase());
  const pick = (name: string) => {
    onPick(name);
    setOpen(false);
    setQ("");
  };
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button type="button" className={className}>
          <Tag className="h-3.5 w-3.5" aria-hidden /> {label}
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-72 p-0" align="start">
        <Command>
          <CommandInput placeholder="Find or create a tag…" value={q} onValueChange={setQ} />
          <CommandList>
            <CommandEmpty>No tags yet.</CommandEmpty>
            {q.trim() && !exact && (
              <CommandGroup>
                <CommandItem value={`__create ${q}`} onSelect={() => pick(q.trim())}>
                  <Plus className="h-3.5 w-3.5" /> Create tag “{q.trim()}”
                </CommandItem>
              </CommandGroup>
            )}
            {Object.entries(groupBy(options, (t) => t.category)).map(([cat, list]) => (
              <CommandGroup key={cat} heading={CATEGORY_LABELS[cat] ?? cat}>
                {list.map((t) => (
                  <CommandItem key={t.slug} value={`${t.name} ${t.slug}`} onSelect={() => pick(t.name)}>
                    <span className="rounded px-1.5 py-0.5 text-[11px] font-medium" style={tagStyle(t.category)}>
                      {t.name}
                    </span>
                    <span className="ml-auto text-xs text-subtle">{t.files}</span>
                  </CommandItem>
                ))}
              </CommandGroup>
            ))}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

export function CollectionPicker({
  collections,
  exclude = [],
  onPick,
  onCreate,
  label = "Add to folder",
  className = triggerCls,
}: {
  collections: FacetCollection[] | undefined;
  exclude?: string[];
  onPick: (id: string) => void;
  onCreate: (name: string) => void;
  label?: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const paths = useCollectionPaths(collections).filter((c) => !exclude.includes(c.id));
  const exact = paths.some((c) => c.name.toLowerCase() === q.trim().toLowerCase() && !c.parentId);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button type="button" className={className}>
          <FolderPlus className="h-3.5 w-3.5" aria-hidden /> {label}
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-96 p-0" align="start">
        <Command>
          <CommandInput placeholder="Find a folder or type a new name…" value={q} onValueChange={setQ} />
          <CommandList className="max-h-80">
            <CommandEmpty>No folders match.</CommandEmpty>
            {q.trim() && !exact && (
              <CommandGroup>
                <CommandItem
                  value={`__create ${q}`}
                  onSelect={() => {
                    onCreate(q.trim());
                    setOpen(false);
                    setQ("");
                  }}
                >
                  <Plus className="h-3.5 w-3.5" /> New folder “{q.trim()}”
                </CommandItem>
              </CommandGroup>
            )}
            <CommandGroup heading="Folders">
              {paths.map((c) => (
                <CommandItem
                  key={c.id}
                  value={`${c.path} ${c.id}`}
                  onSelect={() => {
                    onPick(c.id);
                    setOpen(false);
                    setQ("");
                  }}
                >
                  <FolderTree className="h-3.5 w-3.5 shrink-0 text-subtle" />
                  <span className="truncate" title={c.path}>
                    {c.path}
                  </span>
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

function groupBy<T>(list: T[], key: (t: T) => string) {
  const out: Record<string, T[]> = {};
  for (const item of list) (out[key(item)] ??= []).push(item);
  return out;
}
