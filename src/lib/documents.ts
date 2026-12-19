import { i18nKey } from "@/i18n/ro";

/** Kinds of document in the commons' archive, in the order the upload form offers them. */
export const DOC_KINDS = ["statute", "court", "title", "inheritance", "contract", "minutes", "other"] as const;
export type DocKind = (typeof DOC_KINDS)[number];
export const docKindLabel: Record<DocKind, string> = {
  statute: i18nKey("Statut sau act constitutiv"),
  court: i18nKey("Hotărâre judecătorească"),
  title: i18nKey("Titlu de proprietate sau act cadastral"),
  inheritance: i18nKey("Certificat de moștenitor"),
  contract: i18nKey("Contract"),
  minutes: i18nKey("Proces-verbal sau hotărâre AGA"),
  other: i18nKey("Alt document"),
};
export const docKindOf = (k: string | null | undefined): DocKind => ((DOC_KINDS as readonly string[]).includes(k ?? "") ? (k as DocKind) : "other");

/** Scans (PDF, photos) and the usual office files. The content is checked too (lib/file-sniff), not only the name. */
export const DOC_TYPES: Record<string, string> = {
  pdf: "application/pdf",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  heic: "image/heic",
  heif: "image/heif",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
};
export const DOC_ACCEPT = Object.keys(DOC_TYPES)
  .map((e) => `.${e}`)
  .join(",");

export const DOC_MAX_FILE = 15 * 1024 * 1024;
const MB = 1024 * 1024;
const GB = 1024 * MB;
/**
 * Archive space of one commons, in bytes; null = no limit. An installation has no limit unless it sets
 * ARCHIVE_LIMIT_GB (useful on a small server or a paid bucket). The read-only demo keeps a tiny allowance.
 */
export function storageLimit(opts: { isDemo?: boolean; limitGb?: number | null } = {}): number | null {
  if (opts.isDemo) return 25 * MB;
  return opts.limitGb && opts.limitGb > 0 ? opts.limitGb * GB : null;
}

export const extOf = (name: string) => (name.includes(".") ? (name.split(".").pop()?.toLowerCase() ?? "") : "");

/** "certificat moștenitor Pop Ion.pdf" → "certificat moștenitor Pop Ion": a starting title the user can change. */
export function titleFromFileName(name: string): string {
  const base = name
    .replace(/\.[^.]+$/, "")
    .replace(/[_]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return base.slice(0, 200) || name.slice(0, 200);
}

/** Shown in the browser (inline) rather than downloaded: PDFs and the images every browser can draw. */
export const opensInline = (mime: string) => mime === "application/pdf" || /^image\/(png|jpeg|webp)$/.test(mime);

export function formatBytes(n: number, locale: "ro" | "hu" = "ro"): string {
  const f = (v: number, d: number) => v.toLocaleString(locale === "hu" ? "hu-HU" : "ro-RO", { maximumFractionDigits: d });
  if (n < 1024) return `${n} B`;
  if (n < MB) return `${f(n / 1024, 0)} KB`;
  if (n < 1024 * MB) return `${f(n / MB, 1)} MB`;
  return `${f(n / (1024 * MB), 1)} GB`;
}
