import "server-only";
import ExcelJS from "exceljs";
import { gridFromText } from "@/lib/import-map";
import { DomainError } from "./repo";

/** Largest spreadsheet a member list can be imported from. */
export const IMPORT_MAX_FILE = 10 * 1024 * 1024;

const extOf = (name: string) => (name.split(".").pop() ?? "").toLowerCase();

function cellText(cell: ExcelJS.Cell): string {
  const v = cell.value;
  if (v === null || v === undefined) return "";
  if (v instanceof Date) {
    const d = v;
    return `${String(d.getUTCDate()).padStart(2, "0")}.${String(d.getUTCMonth() + 1).padStart(2, "0")}.${d.getUTCFullYear()}`;
  }
  if (typeof v === "number") return String(v);
  if (typeof v === "object" && "result" in v) {
    const r = (v as { result?: unknown }).result;
    if (r instanceof Date) return cellText({ value: r } as ExcelJS.Cell);
    return r === undefined || r === null ? "" : String(r);
  }
  return (cell.text ?? "").trim();
}

/** CSV / text: UTF-8, or Windows-1250 (what Romanian Excel saves) when UTF-8 does not decode cleanly. */
function decodeText(buf: Buffer) {
  const utf8 = new TextDecoder("utf-8").decode(buf).replace(/^﻿/, "");
  return utf8.includes("�") ? new TextDecoder("windows-1250").decode(buf) : utf8;
}

/** Every sheet of a spreadsheet file as a grid of text cells (at most 20,000 rows × 40 columns each). */
export async function sheetsOf(file: { name: string; data: Buffer }): Promise<{ name: string; grid: string[][] }[]> {
  const ext = extOf(file.name);
  if (ext === "csv" || ext === "txt" || ext === "tsv") return [{ name: file.name, grid: gridFromText(decodeText(file.data)).slice(0, 20000) }];
  if (ext !== "xlsx") throw new DomainError("Doar fișierele .xlsx și .csv se pot citi aici. Salvați fișierul ca .xlsx din Excel.");
  const wb = new ExcelJS.Workbook();
  // exceljs's types predate Node's generic Buffer; the bytes are the same.
  await wb.xlsx.load(file.data as unknown as ArrayBuffer);
  const out: { name: string; grid: string[][] }[] = [];
  for (const ws of wb.worksheets) {
    const grid: string[][] = [];
    const cols = Math.min(40, ws.columnCount);
    ws.eachRow({ includeEmpty: true }, (row, n) => {
      if (n > 20000) return;
      const cells: string[] = [];
      for (let c = 1; c <= cols; c++) cells.push(cellText(row.getCell(c)));
      grid.push(cells);
    });
    while (grid.length && grid[grid.length - 1].every((c) => !c)) grid.pop();
    if (grid.length) out.push({ name: ws.name, grid });
  }
  return out;
}
