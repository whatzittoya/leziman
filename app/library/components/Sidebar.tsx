"use client";

import { useMemo, useState } from "react";
import { CATEGORY_LABELS, TagChip } from "./bits";
import type { FacetCollection } from "./Pickers";

type Facets = {
  tags: { slug: string; name: string; category: string; files: number }[];
  collections: FacetCollection[];
  status: { status: string; files: number }[];
};

const CATEGORY_ORDER = ["doctype", "year", "unit", "topic", "period", "person", "custom"];

/** Left-column extras on the library page: tag filters (folders are shown in the file list, like Drive). */
export function Sidebar({
  facets,
  activeTags,
  onTag,
}: {
  facets: Facets | undefined;
  activeTags: string[];
  onTag: (slug: string) => void;
}) {
  const totalFiles = facets?.status.reduce((n, s) => n + s.files, 0) ?? 0;
  const pending = facets?.status.filter((s) => s.status !== "indexed").reduce((n, s) => n + s.files, 0) ?? 0;

  const byCategory = useMemo(() => {
    const m = new Map<string, Facets["tags"]>();
    for (const t of facets?.tags ?? []) m.set(t.category, [...(m.get(t.category) ?? []), t]);
    return CATEGORY_ORDER.filter((c) => m.has(c)).map((c) => ({ category: c, tags: m.get(c)! }));
  }, [facets]);

  return (
    <div className="mt-4 border-t border-border pt-2" aria-label="Filter by tag">
      {byCategory.map(({ category, tags }) => (
        <TagGroup key={category} category={category} tags={tags} activeTags={activeTags} onTag={onTag} />
      ))}
      <p className="mt-6 px-4 text-xs text-subtle">
        {totalFiles} files{pending ? ` · ${pending} still being read` : ""}
      </p>
    </div>
  );
}

function TagGroup({
  category,
  tags,
  activeTags,
  onTag,
}: {
  category: string;
  tags: Facets["tags"];
  activeTags: string[];
  onTag: (slug: string) => void;
}) {
  const [all, setAll] = useState(false);
  const shown = all ? tags : tags.slice(0, 10);
  return (
    <section className="mt-3">
      <h2 className="mb-1 flex h-8 items-center pl-4 text-sm font-medium text-foreground">
        {CATEGORY_LABELS[category] ?? category}
      </h2>
      <div className="flex flex-wrap gap-1 px-3">
        {shown.map((t) => (
          <TagChip
            key={t.slug}
            name={t.name}
            category={t.category}
            count={t.files}
            active={activeTags.includes(t.slug)}
            onClick={() => onTag(t.slug)}
          />
        ))}
      </div>
      {tags.length > 10 && (
        <button onClick={() => setAll((a) => !a)} className="mt-1 px-3 text-xs font-medium text-primary hover:underline">
          {all ? "Show fewer" : `Show all ${tags.length}`}
        </button>
      )}
    </section>
  );
}
