/**
 * Rule-based auto-classification from a file name and its folder path.
 * Pure functions — no I/O — so they are easy to test and reuse.
 */

export type TagCategory = "doctype" | "unit" | "year" | "person" | "period" | "topic" | "custom";
export type TagHit = { name: string; slug: string; category: TagCategory; source: "rule" | "path" };
export type Classification = { tags: TagHit[]; year?: number; docType?: string; unit?: string };

export const norm = (t: string) =>
  t
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

export const slugify = (t: string) => norm(t).replace(/ /g, "-");

type Rule = { name: string; category: TagCategory; re: RegExp };

/** Document types, most specific first (the first match in the file name becomes `docType`). */
const DOCTYPES: Rule[] = [
  { name: "SK Dekan", category: "doctype", re: /\bsk\b.*\bdekan\b|\bsurat keputusan\b/ },
  { name: "SKP", category: "doctype", re: /\b(e ?)?skp\b|sasaran kinerja pegawai/ },
  { name: "LAKIN", category: "doctype", re: /\blakin\b|laporan kinerja/ },
  { name: "Notula", category: "doctype", re: /\bnotul(a|en|ensi)\b/ },
  { name: "Renstra", category: "doctype", re: /\brenstra\b|rencana strategis/ },
  { name: "Perjanjian Kinerja", category: "doctype", re: /perjanjian kinerja/ },
  { name: "Rencana Aksi", category: "doctype", re: /rencana aksi/ },
  { name: "Rencana Kinerja", category: "doctype", re: /rencana kinerja/ },
  { name: "RKA", category: "doctype", re: /\brka\b/ },
  { name: "ToR", category: "doctype", re: /\btor\b|kerangka acuan/ },
  { name: "SOP", category: "doctype", re: /\bsop\b/ },
  { name: "Surat Tugas", category: "doctype", re: /surat tugas/ },
  { name: "Berita Acara", category: "doctype", re: /berita acara/ },
  { name: "Daftar Hadir", category: "doctype", re: /daftar hadir|absensi/ },
  { name: "Undangan", category: "doctype", re: /\bundangan\b/ },
  { name: "Pedoman", category: "doctype", re: /\bpedoman\b|\bpanduan\b|\bjuknis\b/ },
  { name: "Matriks", category: "doctype", re: /\bmatriks\b/ },
  { name: "Laporan", category: "doctype", re: /\blaporan\b/ },
];

const TOPICS: Rule[] = [
  { name: "IKU", category: "topic", re: /\biku\b|indikator kinerja utama/ },
  { name: "Evaluasi Kinerja", category: "topic", re: /evaluasi kinerja|\bevaluasi\b/ },
  { name: "Pengukuran Kinerja", category: "topic", re: /pengukuran kinerja/ },
  { name: "Audit", category: "topic", re: /\baudit\b/ },
  { name: "ISO 21001", category: "topic", re: /\biso\b/ },
  { name: "Reviu", category: "topic", re: /\breviu\b|\breview\b/ },
  { name: "Dosen", category: "topic", re: /\bdosen\b|tenaga pendidik/ },
  { name: "Tendik", category: "topic", re: /\btendik\b|tenaga kependidikan/ },
  { name: "PNS", category: "topic", re: /\bpns\b/ },
  { name: "PPPK", category: "topic", re: /\bpppk\b/ },
  { name: "Rapat Pimpinan", category: "topic", re: /\bdph\b|rapat (koordinasi )?pimpinan/ },
  { name: "Dokumentasi", category: "topic", re: /\bdokumentasi\b|\bfoto\b/ },
];

const UNITS: Rule[] = [
  { name: "Administrasi Publik", category: "unit", re: /adm(inistrasi)? publik|\bilmu administrasi negara\b/ },
  { name: "Administrasi Bisnis", category: "unit", re: /adm(inistrasi)? bisnis/ },
  { name: "Sosiologi", category: "unit", re: /\bsosiologi\b/ },
  { name: "Ilmu Komunikasi", category: "unit", re: /ilmu komunikasi|\bikom\b/ },
  { name: "Ilmu Pemerintahan", category: "unit", re: /ilmu pemerintahan/ },
  { name: "Hubungan Internasional", category: "unit", re: /hubungan internasional/ },
  { name: "Usaha Perjalanan Wisata", category: "unit", re: /\bupw\b|perjalanan wisata/ },
];

const MONTHS: [string, RegExp][] = [
  ["Januari", /\bjan(uari)?\b/],
  ["Februari", /\bfeb(ruari)?\b/],
  ["Maret", /\bmar(et)?\b/],
  ["April", /\bapr(il)?\b/],
  ["Mei", /\bmei\b/],
  ["Juni", /\bjun(i)?\b/],
  ["Juli", /\bjul(i)?\b/],
  ["Agustus", /\bag(u)?s(tus)?\b/],
  ["September", /\bsep(t(ember)?)?\b/],
  ["Oktober", /\bokt(ober)?\b/],
  ["November", /\bnov(ember)?\b/],
  ["Desember", /\bdes(ember)?\b/],
];
const QUARTERS: [string, RegExp][] = [
  ["Triwulan IV", /\b(tw|triwulan) ?(iv|4)\b/],
  ["Triwulan III", /\b(tw|triwulan) ?(iii|3)\b/],
  ["Triwulan II", /\b(tw|triwulan) ?(ii|2)\b/],
  ["Triwulan I", /\b(tw|triwulan) ?(i|1)\b/],
];

/** Years written plainly (2025) or inside a DDMMYYYY date (16102025). */
function yearsIn(text: string): number[] {
  const out: number[] = [];
  text = text.replace(/\biso \d{4,5} \d{4}\b/g, " "); // "ISO 21001:2018" is a standard, not a year
  for (const m of text.matchAll(/(?:^|[^0-9])(?:[0-3][0-9][01][0-9])?(20[0-4][0-9])(?![0-9])/g)) out.push(Number(m[1]));
  return out;
}

export function classify(fileName: string, folderPath: string[]): Classification {
  const base = fileName.replace(/\.[a-z0-9]{2,5}$/i, "");
  const nameN = norm(base);
  const folders = folderPath.map(norm);
  const pathN = folders.join(" / ");
  const hits = new Map<string, TagHit>();
  const add = (name: string, category: TagCategory, source: TagHit["source"]) => {
    const slug = slugify(name);
    const prev = hits.get(slug);
    if (!prev || (prev.source === "path" && source === "rule")) hits.set(slug, { name, slug, category, source });
  };

  let docType: string | undefined;
  for (const r of DOCTYPES) {
    if (r.re.test(nameN)) {
      add(r.name, r.category, "rule");
      docType ??= r.name;
    }
  }
  // Path-derived doc type only from the closest folder that matches, so one generic parent folder doesn't tag everything.
  if (!docType) {
    for (const f of [...folders].reverse()) {
      const r = DOCTYPES.find((d) => d.re.test(f));
      if (r) {
        add(r.name, r.category, "path");
        docType = r.name;
        break;
      }
    }
  }

  let unit: string | undefined;
  for (const r of [...TOPICS, ...UNITS]) {
    if (r.re.test(nameN)) add(r.name, r.category, "rule");
    else if (r.re.test(pathN)) add(r.name, r.category, "path");
    if (r.category === "unit" && (r.re.test(nameN) || r.re.test(pathN))) unit ??= r.name;
  }

  for (const [name, re] of [...QUARTERS, ...MONTHS]) {
    if (re.test(nameN)) {
      add(name, "period", "rule");
      if (QUARTERS.some(([q]) => q === name)) break; // "TW III" shouldn't also match "TW I"
    }
  }

  const nameYears = yearsIn(nameN);
  let year: number | undefined = nameYears[0];
  if (!year) {
    for (const f of [...folders].reverse()) {
      const ys = yearsIn(f);
      if (ys.length) {
        year = ys[0];
        break;
      }
    }
  }
  if (year) add(String(year), "year", nameYears.length ? "rule" : "path");

  return { tags: [...hits.values()], year, docType, unit };
}
