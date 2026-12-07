"use client";

import Link from "next/link";
import { AlertTriangle, CheckCircle2, Clock, Copy, FileStack, FolderTree, Loader2, ScanText, Tags, XCircle } from "lucide-react";
import { useQuery } from "@/lib/data/hooks";
import { api } from "@/lib/api";
import { FileTypeIcon, fmtSize } from "../components/bits";
import { AppShell } from "../components/AppShell";

const nf = new Intl.NumberFormat("id-ID");

export default function LibraryOverviewPage() {
  return (
    <AppShell plain>
      <Overview />
    </AppShell>
  );
}

function Overview() {
  const data = useQuery(api.library.libraryOverview);
  if (!data) return <div className="p-8 text-sm text-subtle">Loading…</div>;
  const t = data.totals;
  const duplicates = Math.max(0, t.sources - t.files);
  const count = (s: string) => data.status.find((x) => x.status === s)?.files ?? 0;
  const waiting = count("queued") + count("extracting") + count("ocr");
  const failed = count("error");

  return (
    <div>
      <div className="mx-auto max-w-6xl px-2 pb-6 pt-2">
        <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-[22px] font-normal">Library overview</h1>
            <p className="text-sm text-muted">What is in the library, how it is organized, and what needs attention.</p>
          </div>
          <Link href="/library" className="rounded-full bg-primary px-5 py-2.5 text-sm font-medium text-white hover:bg-[#0842a0]">
            Open library
          </Link>
        </header>

        <section className="grid grid-cols-2 gap-3 lg:grid-cols-5" aria-label="Totals">
          <Stat icon={FileStack} label="Files" value={nf.format(t.files)} note={`${fmtSize(t.bytes)} stored`} />
          <Stat
            icon={Copy}
            label="Duplicates merged"
            value={nf.format(duplicates)}
            note="copies found on Drive, kept once"
          />
          <Stat
            icon={ScanText}
            label="Searchable pages"
            value={nf.format(t.pages)}
            note={`${nf.format(t.ocrFiles)} files read by OCR`}
          />
          <Stat icon={FolderTree} label="Folders" value={nf.format(t.collections)} note={`${nf.format(t.tags)} tags in use`} />
          <Stat
            icon={AlertTriangle}
            label="Needs attention"
            value={nf.format(failed + t.noDoctype)}
            note={`${failed} unreadable · ${t.noDoctype} without a type`}
            tone={failed + t.noDoctype > 0 ? "warn" : undefined}
          />
        </section>

        <div className="mt-6 grid gap-4 lg:grid-cols-2">
          <Card title="Document types" subtitle="Files per type. Click a bar to see the files.">
            <Bars
              rows={[
                ...data.doctypes.map((d) => ({ key: d.slug, label: d.name, value: d.files, href: `/library?tag=${d.slug}` })),
                ...(t.noDoctype
                  ? [{ key: "_none", label: "No type yet", value: t.noDoctype, muted: true }]
                  : []),
              ]}
              total={t.files}
            />
          </Card>

          <Card title="Years" subtitle="Files per year, from the file name or its folder.">
            <Bars
              rows={data.years.map((y) => ({ key: y.slug, label: y.name, value: y.files, href: `/library?tag=${y.slug}` }))}
              total={t.files}
            />
          </Card>

          <Card title="Text reading" subtitle="Files are searchable by content once their text is read.">
            <ul className="space-y-2 text-sm">
              <StatusRow icon={CheckCircle2} cls="text-emerald-700" label="Readable and searchable" value={count("indexed")} />
              <StatusRow icon={Clock} cls="text-zinc-600" label="Waiting to be read" value={count("queued")} />
              <StatusRow
                icon={Loader2}
                cls="text-blue-700"
                label="Being read now"
                value={count("extracting") + count("ocr")}
              />
              <StatusRow icon={XCircle} cls="text-red-700" label="Could not be read" value={failed} />
            </ul>
            {waiting > 0 && (
              <p className="mt-3 rounded-md bg-secondary px-3 py-2 text-xs text-muted">
                Waiting files are read by the background worker (<code className="font-mono">worker/extract.ts</code>) or right
                after upload.
              </p>
            )}
            {data.problems.length > 0 && (
              <div className="mt-4">
                <h3 className="mb-1 text-xs font-semibold text-muted">Unreadable files</h3>
                <ul className="divide-y divide-border rounded-md border border-border text-xs">
                  {data.problems.map((p) => (
                    <li key={p.id} className="px-3 py-1.5">
                      <Link href={`/library?file=${p.id}`} className="font-medium hover:underline">
                        {p.name}
                      </Link>
                      {p.error && <div className="truncate text-subtle">{p.error}</div>}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </Card>

          <Card title="File formats" subtitle="Number of files and storage used.">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-subtle">
                  <th className="pb-1 font-medium">Format</th>
                  <th className="pb-1 text-right font-medium">Files</th>
                  <th className="pb-1 text-right font-medium">Size</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {data.kinds.map((k) => (
                  <tr key={k.kind}>
                    <td className="py-1.5">{k.kind}</td>
                    <td className="py-1.5 text-right tabular-nums">{nf.format(k.files)}</td>
                    <td className="py-1.5 text-right tabular-nums text-muted">{fmtSize(k.bytes)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>

          {data.units.length > 0 && (
            <Card title="Units" subtitle="Files linked to a study programme or unit.">
              <Bars
                rows={data.units.map((u) => ({ key: u.slug, label: u.name, value: u.files, href: `/library?tag=${u.slug}` }))}
                total={t.files}
              />
            </Card>
          )}

          <Card title="Recently added" subtitle="Newest files from imports and uploads.">
            <ul className="divide-y divide-border">
              {data.recent.map((r) => (
                <li key={r.id}>
                  <Link href={`/library?file=${r.id}`} className="flex items-center gap-2 py-1.5 text-sm hover:underline">
                    <FileTypeIcon mime={r.mime} name={r.name} className="h-4 w-4 shrink-0" />
                    <span className="min-w-0 flex-1 truncate">{r.name}</span>
                    <span className="shrink-0 text-xs text-subtle">
                      {r.origin === "upload" ? "uploaded" : "imported"} {relTime(r.createdAt)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </Card>

          <Card title="Folders made by people" subtitle="Folders created in the app (imported Drive folders not included).">
            {data.myCollections.length === 0 ? (
              <p className="text-sm text-muted">
                None yet. Select files in the library and choose <strong>Add to folder</strong> to make one.
              </p>
            ) : (
              <ul className="divide-y divide-border">
                {data.myCollections.map((c) => (
                  <li key={c.id}>
                    <Link href={`/library?in=${c.id}`} className="flex items-center gap-2 py-1.5 text-sm hover:underline">
                      <FolderTree className="h-4 w-4 shrink-0 text-subtle" aria-hidden />
                      <span className="min-w-0 flex-1 truncate">{c.name}</span>
                      <span className="text-xs text-subtle">{c.files} files</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          {t.untagged > 0 && (
            <Card title="Untagged files" subtitle="Files with no tags are harder to find by filter.">
              <p className="flex items-center gap-2 text-sm">
                <Tags className="h-4 w-4 text-subtle" aria-hidden />
                {t.untagged} file{t.untagged === 1 ? " has" : "s have"} no tags yet.
              </p>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}

function Stat({
  icon: Icon,
  label,
  value,
  note,
  tone,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: string;
  note: string;
  tone?: "warn";
}) {
  return (
    <div className="rounded-2xl bg-surface p-4">
      <div className="flex items-center gap-1.5 text-xs font-medium text-muted">
        <Icon className={`h-3.5 w-3.5 ${tone === "warn" ? "text-amber-600" : ""}`} aria-hidden />
        {label}
      </div>
      <div className="mt-1 text-2xl font-semibold tabular-nums">{value}</div>
      <div className="mt-0.5 text-xs text-subtle">{note}</div>
    </div>
  );
}

function Card({ title, subtitle, children }: { title: string; subtitle?: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl bg-surface p-5">
      <h2 className="text-base font-medium">{title}</h2>
      {subtitle && <p className="mb-4 text-xs text-subtle">{subtitle}</p>}
      {children}
    </section>
  );
}

type BarRow = { key: string; label: string; value: number; href?: string; muted?: boolean };

/** Single-series horizontal bars: one hue, value labels in text ink, the row is the hover/click target. */
function Bars({ rows, total }: { rows: BarRow[]; total: number }) {
  if (rows.length === 0) return <p className="text-sm text-muted">No data yet.</p>;
  const max = Math.max(...rows.map((r) => r.value), 1);
  return (
    <ul className="space-y-0.5" role="list">
      {rows.map((r) => {
        const pct = total ? Math.round((r.value / total) * 100) : 0;
        const body = (
          <>
            <span className="w-36 shrink-0 truncate text-sm" title={r.label}>
              {r.label}
            </span>
            <span className="relative h-4 flex-1" aria-hidden>
              <span
                className="absolute inset-y-0 left-0 rounded-r"
                style={{
                  width: `${Math.max(1.5, (r.value / max) * 100)}%`,
                  background: r.muted ? "var(--input)" : "var(--primary)",
                }}
              />
            </span>
            <span className="w-16 shrink-0 text-right text-sm tabular-nums">
              {nf.format(r.value)}
              <span className="ml-1 text-xs text-subtle">{pct}%</span>
            </span>
          </>
        );
        const title = `${r.label}: ${nf.format(r.value)} file${r.value === 1 ? "" : "s"} (${pct}% of the library)`;
        return (
          <li key={r.key}>
            {r.href ? (
              <Link href={r.href} title={title} className="flex items-center gap-3 rounded px-1 py-1 hover:bg-hover">
                {body}
              </Link>
            ) : (
              <div title={title} className="flex items-center gap-3 rounded px-1 py-1">
                {body}
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function StatusRow({
  icon: Icon,
  cls,
  label,
  value,
}: {
  icon: React.ComponentType<{ className?: string }>;
  cls: string;
  label: string;
  value: number;
}) {
  return (
    <li className="flex items-center gap-2">
      <Icon className={`h-4 w-4 ${cls}`} aria-hidden />
      <span>{label}</span>
      <span className="ml-auto tabular-nums font-medium">{nf.format(value)}</span>
    </li>
  );
}

function relTime(ms: number) {
  const s = (Date.now() - ms) / 1000;
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return new Date(ms).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" });
}

