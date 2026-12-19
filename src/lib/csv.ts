/**
 * CSV for Excel in Romania: semicolon-separated, UTF-8 with a BOM (so diacritics open right), every cell quoted.
 * A cell that starts like a formula (= + - @, tab, carriage return) gets a leading apostrophe, so a name typed by a
 * customer never runs as a formula when the file is opened.
 */
export function toCsv(rows: (string | number | boolean | Date | null | undefined)[][]) {
  const cell = (v: string | number | boolean | Date | null | undefined) => {
    let s = v instanceof Date ? v.toISOString().slice(0, 10) : v === null || v === undefined ? "" : typeof v === "boolean" ? (v ? "da" : "nu") : String(v);
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return `"${s.replace(/"/g, '""')}"`;
  };
  return `﻿${rows.map((r) => r.map(cell).join(";")).join("\r\n")}\r\n`;
}
