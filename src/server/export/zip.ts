import "server-only";
import archiver from "archiver";
import type { T } from "@/i18n/translate";
import { readDocument } from "../documents";
import { type ExportFile, exportFileNames, type FullExport } from "./full-export";

/** Kinds that are already compressed: stored as they are (deflating a scan only costs time). */
const STORED = /\.(pdf|jpe?g|png|webp|heic|heif|docx|xlsx)$/i;

/**
 * The export as a zip stream: the Excel workbook, the JSON file, every document in its folder, then the read-me (which
 * names any document that could not be read). Entries go in one at a time, so a large archive never sits in memory:
 * the next document is read only after the previous one was taken by the zip. Archives over 4 GB use ZIP64.
 */
/** Adds one entry and waits until the zip took it (so the next document is read only then). */
export type AddEntry = (data: Buffer | string, name: string, store?: boolean) => Promise<void>;

export function zipWriter() {
  const zip = archiver("zip", { zlib: { level: 6 } });
  zip.on("warning", (e) => console.warn("[export] zip warning", e.message));
  zip.on("error", (e) => console.error("[export] zip error", e.message));
  const add: AddEntry = (data, name, store = false) =>
    new Promise<void>((resolve) => {
      zip.once("entry", () => resolve());
      zip.append(data, { name, store, date: new Date() });
    });
  return { zip, add };
}

/** One commons' export into a zip, under `prefix` (e.g. "Obștea Brazi/"): workbook, JSON, documents, then the read-me. */
export async function appendExport(add: AddEntry, orgId: string, ex: FullExport, t: T, prefix = "") {
  const names = exportFileNames(t);
  const missing: ExportFile[] = [];
  await add(Buffer.from(await ex.workbook.xlsx.writeBuffer()), `${prefix}${names.workbook}`, true);
  await add(JSON.stringify(ex.json, null, 2), `${prefix}${names.json}`);
  for (const f of ex.files) {
    const d = await readDocument(orgId, f.id).catch((e) => {
      console.error("[export] document unreadable", f.id, e instanceof Error ? e.message : e);
      return null;
    });
    if (!d) {
      missing.push(f);
      continue;
    }
    await add(d.data, `${prefix}${f.path}`, STORED.test(f.path));
  }
  await add(ex.readme(missing), `${prefix}${names.readme}`);
  return missing;
}

export function exportZip(orgId: string, ex: FullExport, t: T) {
  const { zip, add } = zipWriter();
  const fill = async () => {
    try {
      await appendExport(add, orgId, ex, t);
      await zip.finalize();
    } catch (e) {
      console.error("[export] failed", e instanceof Error ? e.message : e);
      zip.abort();
    }
  };
  void fill();
  return zip;
}
