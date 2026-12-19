/**
 * Search that ignores case and diacritics, so "barsan" finds "Bârsan", "stefan" finds both "Ștefan" (comma)
 * and "Ştefan" (cedilla), and "szekely" finds "Székely". Use for every free-text filter in the UI.
 */
export function normalizeSearch(s: string | null | undefined): string {
  return (s ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "") // combining marks: ă â î ș ț (cedilla and comma forms) á é ő ű …
    .replace(/[ßđłø]/g, (c) => ({ ß: "ss", đ: "d", ł: "l", ø: "o" })[c] ?? c)
    .replace(/\s+/g, " ")
    .trim();
}

/** True when every word of `query` appears somewhere in the joined `fields` (order-independent). */
export function matches(fields: string | (string | number | null | undefined)[], query: string): boolean {
  const q = normalizeSearch(query);
  if (!q) return true;
  const hay = normalizeSearch(Array.isArray(fields) ? fields.filter((f) => f !== null && f !== undefined).join(" ") : fields);
  return q.split(" ").every((w) => hay.includes(w));
}
