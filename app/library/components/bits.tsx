"use client";

import { FileImage, FileSpreadsheet, FileText, File as FileIcon, Presentation, X } from "lucide-react";
import { snippetParts } from "@/lib/library/snippet";

const TAG_VARS: Record<string, string> = {
  doctype: "doctype",
  unit: "unit",
  year: "year",
  topic: "topic",
  person: "person",
};

export function tagStyle(category: string): React.CSSProperties {
  const v = TAG_VARS[category] ?? "year";
  return { background: `var(--tag-${v}-bg)`, color: `var(--tag-${v}-fg)` };
}

export function TagChip({
  name,
  category,
  active,
  onClick,
  onRemove,
  count,
}: {
  name: string;
  category: string;
  active?: boolean;
  onClick?: () => void;
  onRemove?: () => void;
  count?: number;
}) {
  const body = (
    <>
      {name}
      {count !== undefined && <span className="opacity-60">{count}</span>}
      {onRemove && <X className="h-3 w-3" aria-hidden />}
    </>
  );
  const cls = `inline-flex max-w-full items-center gap-1 truncate rounded px-1.5 py-0.5 text-[11px] font-medium leading-4 ${
    active ? "ring-2 ring-primary ring-offset-1" : ""
  }`;
  if (onClick || onRemove) {
    return (
      <button
        type="button"
        onClick={onRemove ?? onClick}
        className={`${cls} hover:brightness-95`}
        style={tagStyle(category)}
        aria-pressed={onClick ? !!active : undefined}
        aria-label={onRemove ? `Remove filter ${name}` : undefined}
      >
        {body}
      </button>
    );
  }
  return (
    <span className={cls} style={tagStyle(category)}>
      {body}
    </span>
  );
}

export function FileTypeIcon({ mime, name, className = "h-5 w-5" }: { mime: string; name: string; className?: string }) {
  const n = name.toLowerCase();
  if (mime.startsWith("image/")) return <FileImage className={`${className} text-violet-600`} aria-hidden />;
  if (mime === "application/pdf") return <FileText className={`${className} text-red-600`} aria-hidden />;
  if (/sheet|excel/.test(mime) || /\.xlsx?$/.test(n)) return <FileSpreadsheet className={`${className} text-emerald-600`} aria-hidden />;
  if (/presentation|powerpoint/.test(mime)) return <Presentation className={`${className} text-orange-600`} aria-hidden />;
  if (/word/.test(mime)) return <FileText className={`${className} text-blue-600`} aria-hidden />;
  return <FileIcon className={`${className} text-zinc-500`} aria-hidden />;
}

export function Snippet({ text }: { text: string }) {
  return (
    <>
      {snippetParts(text).map((p, i) =>
        p.hit ? (
          <mark key={i} className="rounded-sm bg-highlight px-0.5 text-foreground">
            {p.text}
          </mark>
        ) : (
          <span key={i}>{p.text}</span>
        ),
      )}
    </>
  );
}

/** Highlights words that start with any of the query words (for the full page text). */
export function Highlighted({ text, words }: { text: string; words: string[] }) {
  const ws = words.filter((w) => w.length >= 2).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  if (!ws.length) return <>{text}</>;
  const re = new RegExp(`(\\b(?:${ws.join("|")})[\\p{L}\\p{N}]*)`, "giu");
  return (
    <>
      {text.split(re).map((part, i) =>
        i % 2 === 1 ? (
          <mark key={i} className="rounded-sm bg-highlight px-0.5">
            {part}
          </mark>
        ) : (
          <span key={i}>{part}</span>
        ),
      )}
    </>
  );
}

export const fmtSize = (n: number) =>
  n >= 1 << 20 ? `${(n / (1 << 20)).toFixed(1)} MB` : n >= 1024 ? `${Math.round(n / 1024)} KB` : `${n} B`;

export const CATEGORY_LABELS: Record<string, string> = {
  doctype: "Document type",
  year: "Year",
  unit: "Unit",
  topic: "Topic",
  period: "Period",
  person: "Person",
  custom: "Other",
};
