import { z } from "zod";
import { i18nKey } from "@/i18n/ro";
import { parseBirthDate } from "@/lib/domain/egalitarian";
import { parseShare } from "@/lib/domain/shares";
import { findExisting, indexByName, nameKey as nameKeyOf, type PersonLike, samePerson } from "@/lib/duplicates";
import { normalizeSearch } from "@/lib/search";

/**
 * Column mapping for the assisted import (admin → "Importuri cerute"): a spreadsheet arrives as a grid of text cells,
 * the columns are guessed from the header (or the content), the admin can remap each one, fix a cell or skip a row,
 * and the result is the same row shape the in-app import uses. Pure: shared by the admin page and its tests.
 */
export type Field =
  | "registryNo"
  | "fullName"
  | "firstName"
  | "locality"
  | "address"
  | "phone"
  | "email"
  | "shares"
  | "sharesOl"
  | "sharesAri"
  | "percent"
  | "status"
  | "birthDate"
  | "ignore";

/** Member states a register can bring in (deceased members often still hold their share until heirs come). */
export type ImportStatus = "active" | "deceased" | "succession" | "suspended";

export const FIELDS: Record<Field, string> = {
  registryNo: i18nKey("Nr. registru"),
  fullName: i18nKey("Nume (sau nume complet)"),
  firstName: i18nKey("Prenume (se adaugă la nume)"),
  locality: i18nKey("Localitate"),
  address: i18nKey("Adresă"),
  phone: i18nKey("Telefon"),
  email: i18nKey("Email"),
  shares: i18nKey("Cotă"),
  sharesOl: i18nKey("Cotă, partea în öl / stânjeni pătrați (1 jugăr = 1600)"),
  sharesAri: i18nKey("Cotă, partea în ari (1 ha = 100 ari)"),
  percent: i18nKey("Procent (Răzeș îl calculează, nu se importă)"),
  status: i18nKey("Stare"),
  birthDate: i18nKey("Data nașterii"),
  ignore: i18nKey("— nu se importă —"),
};

/** Import request states as the admin sees them. */
export const STATUS_LABEL: Record<string, string> = {
  new: i18nKey("de introdus"),
  done: i18nKey("introdusă, de verificat de obște"),
  confirmed: i18nKey("confirmată de obște"),
  undone: i18nKey("anulată de obște"),
  cancelled: i18nKey("închisă fără import"),
};

/** Header words per field, compared without diacritics and case (Romanian and Hungarian registers). */
const HEADERS: [Field, RegExp][] = [
  ["registryNo", /^(nr|numar|nr\.? ?(crt|reg|registru|matricol)|numar (de )?(ordine|registru|matricol)|pozitie|poz|sorszam|ssz|sz)\b\.?/],
  ["firstName", /^(prenume|prenumele|keresztnev|utonev)/],
  [
    "fullName",
    /^(nume|numele|nume si prenume|nume prenume|nume, prenume|membru|proprietar|mostenitor|mostenitorul|titular|solicitant|petent|beneficiar|nev|tag neve|tulajdonos|orokos)/,
  ],
  ["birthDate", /^(data nasterii|data de nastere|nascut|nasterii|data nast|szuletesi|szuletett|szul)/],
  ["locality", /^(localitate|localitatea|sat|satul|domiciliu|localit|telepules|helyseg|falu)/],
  ["email", /^(e-?mail|mail|adresa (de )?e-?mail|email cim)/],
  ["address", /^(adresa|adresa completa|strada|str\.?|cim|lakcim)/],
  ["phone", /^(telefon|tel\.?|mobil|telefonszam)/],
  ["percent", /^(procent|procentul|procent din|%|szazalek)/],
  ["status", /^(stare|starea|stare membru|status|situatie|allapot)/],
  ["sharesOl", /^(negyszogol|nszol|n\.? ?ol|ol|stanjeni patrati|stj\.? patrati)/],
  ["sharesAri", /^(ari|arii)/],
  [
    "shares",
    /^(cota|cote|cota parte|drept|drepturi|stanjeni|stanjen|ha|hectare|suprafata|parti|arany|resz|reszarany|hold|kh|kat\.? ?hold|jugar|jugare|iugar|iugare)/,
  ],
];

const WHOLE = HEADERS.map(([f, re]) => [f, new RegExp(`${re.source}(?![a-z0-9])`)] as const);

const DATE = /^(\d{4}-\d{1,2}-\d{1,2}|\d{1,2}[./-]\d{1,2}[./-]\d{4})$/;
const NUMBER = /^\d+([.,]\d+)?$/;

/** Headers of columns that are never member data: other documents' numbers, and the ancestor named in reconstitution annexes. */
function notMemberData(h: string): boolean {
  return (
    /^(nr\.?|numar|numarul) ?(de )?(cerere|cererii|dosar|act|cf|carte|cad|topo|titlu|inreg|adeverinta)/.test(h) ||
    /^iktato/.test(h) ||
    // Reconstitution annexes name the ancestor (autor) next to the heir: the member is the heir.
    /\b(autor|autorului|ascendent|antecesor|defunct|defunctului|fost proprietar|fostul proprietar|orokhagyo)\b/.test(h)
  );
}

export function fieldForHeader(cell: string): Field | null {
  const h = normalizeSearch(cell).replace(/[:*]+$/, "");
  if (!h) return null;
  // "Nr. telefon" is a phone; "Nr. cerere", "Nr. dosar", "Nr. CF" are other documents' numbers, not the register's.
  if (/^(nr\.?|numar|numarul) ?(de )?(tel|telefon|mobil)/.test(h)) return "phone";
  // "Nr. stânjeni", "Număr drepturi": how much the member holds, not their register number.
  if (/^(nr\.?|numar|numarul) ?(de )?(stanjeni|stanjen|drepturi|drept|cote|parti|ha|hectare|boi|hold|jugare|iugare)\b/.test(h)) return "shares";
  if (notMemberData(h)) return null;
  // A header word must end where the cell's word ends ("ha" is hectares, "hatar" is not).
  for (const [f, re] of WHOLE) if (re.test(h)) return f;
  return null;
}

/** The first of the first 10 rows that looks like a header (two or more known column names). -1 when there is none. */
export function findHeaderRow(grid: string[][]): number {
  for (let i = 0; i < Math.min(10, grid.length); i++) {
    if (grid[i].filter((c) => fieldForHeader(c)).length >= 2) return i;
  }
  return -1;
}

/**
 * Guess what every column holds: from the header row when there is one, otherwise from the content (small growing
 * integers = register numbers, dates = birth dates, decimals = shares, the first long text column = the name).
 */
export function detectColumns(grid: string[][], opts: { egalitarian?: boolean } = {}): { headerRow: number; fields: Field[] } {
  const width = Math.max(0, ...grid.map((r) => r.length));
  const headerRow = findHeaderRow(grid);
  const fields: Field[] = Array.from({ length: width }, () => "ignore");
  const used = new Set<Field>();
  if (headerRow >= 0) {
    grid[headerRow].forEach((c, i) => {
      const f = fieldForHeader(c);
      if (f && !used.has(f)) {
        fields[i] = f;
        used.add(f);
      }
    });
  }
  const body = grid.slice(headerRow + 1, headerRow + 1 + 200).filter((r) => r.some((c) => c.trim()));
  const share = (i: number, test: (v: string) => boolean) => {
    const vals = body.map((r) => (r[i] ?? "").trim()).filter(Boolean);
    return vals.length ? vals.filter(test).length / vals.length : 0;
  };
  for (let i = 0; i < width; i++) {
    if (fields[i] !== "ignore") continue;
    if (headerRow >= 0 && notMemberData(normalizeSearch(grid[headerRow][i]))) continue;
    const ints = body.map((r) => (r[i] ?? "").trim()).filter((v) => /^\d{1,5}$/.test(v));
    if (!used.has("registryNo") && i === 0 && ints.length >= body.length * 0.8 && ints.length > 0) {
      fields[i] = "registryNo";
      used.add("registryNo");
    } else if (!used.has("birthDate") && share(i, (v) => DATE.test(v)) >= 0.6) {
      fields[i] = "birthDate";
      used.add("birthDate");
    } else if (!used.has("shares") && !opts.egalitarian && share(i, (v) => NUMBER.test(v.replace(/\s/g, ""))) >= 0.8) {
      fields[i] = "shares";
      used.add("shares");
    } else if (!used.has("fullName") && share(i, (v) => /\p{L}{2,}/u.test(v) && v.includes(" ")) >= 0.6) {
      fields[i] = "fullName";
      used.add("fullName");
    } else if (used.has("fullName") && !used.has("locality") && share(i, (v) => /\p{L}{2,}/u.test(v)) >= 0.6) {
      fields[i] = "locality";
      used.add("locality");
    }
  }
  if (!fields.includes("shares")) {
    const part = fields.findIndex((f) => f === "sharesOl" || f === "sharesAri");
    if (part >= 0) fields[part] = "shares";
  }
  if (opts.egalitarian) for (let i = 0; i < width; i++) if (["shares", "sharesOl", "sharesAri", "status", "percent"].includes(fields[i])) fields[i] = "ignore";
  return { headerRow, fields };
}

export type MappedRow = {
  /** Position in the grid (0-based), stable across edits. */
  index: number;
  registryNo: number | null;
  fullName: string;
  locality: string | null;
  address: string | null;
  phone: string | null;
  email: string | null;
  status: ImportStatus | null;
  shares: string;
  birthDate: string | null;
  units: number;
  errors: string[];
  warnings: string[];
  /** The member already in the commons this row repeats (same name and village, nothing that tells them apart). */
  duplicateOf?: { registryNo: number; fullName: string; identical: boolean };
  /** An earlier row of the same file that this row repeats in every column it fills (spreadsheet row number, 1-based). */
  repeatOfRow?: number;
};

export type Edits = Record<number, Partial<Record<Field, string>>>;

const clean = (s: string | undefined) => (s ?? "").replace(/\s+/g, " ").trim();

/** A state written in words, in Romanian or Hungarian, with or without diacritics. Null when it is not recognised. */
export function parseStatus(raw: string): ImportStatus | null {
  const s = normalizeSearch(raw);
  if (!s) return "active";
  if (/^(activ|activa|active|aktiv|da)\b/.test(s)) return "active";
  if (/^(decedat|decedata|decedati|mort|defunct|elhunyt)/.test(s)) return "deceased";
  if (/(succesiune|mostenire|mostenitori|hagyatek)/.test(s)) return "succession";
  if (/^(suspendat|suspendata|felfuggesztett)/.test(s)) return "suspended";
  return null;
}

/**
 * A share written over two columns: jugăr / hold and öl (1 jugăr = 1600 öl), or hectares and ari (1 ha = 100 ari).
 * Returns the share as one decimal number in the main unit, or the raw text when a part is not a number (so it is flagged).
 */
export function combineShares(main: string, ol: string, ari: string): string {
  const m = main.replace(/\s/g, "");
  const o = ol.replace(/\s/g, "");
  const a = ari.replace(/\s/g, "");
  if (!o && !a) return m;
  const num = (v: string) => (v ? (/^\d+([.,]\d+)?$/.test(v) ? Number(v.replace(",", ".")) : Number.NaN) : 0);
  const total = num(m) + num(o) / 1600 + num(a) / 100;
  if (!Number.isFinite(total)) return [m, o, a].filter(Boolean).join("+");
  return String(Math.round(total * 1_000_000) / 1_000_000).replace(".", ",");
}

// The same check the server applies (import-rows.ts), so a row the preview accepts is never refused on save.
const validEmail = (s: string) => z.string().email().safeParse(s).success;

/** Turns the grid into rows with the chosen mapping and the admin's corrections, then validates them. */
export function buildRows(
  grid: string[][],
  opts: {
    fields: Field[];
    headerRow: number;
    edits?: Edits;
    skip?: ReadonlySet<number>;
    egalitarian?: boolean;
    /** Register numbers already used in the commons. */
    existingNos?: ReadonlySet<number>;
    /** Members already in the commons, to flag rows that repeat one of them. */
    existing?: (PersonLike & { registryNo: number })[];
    /** "Actualizez membrii existenți": rows find their member by number; name and share are not required. */
    update?: boolean;
  },
): MappedRow[] {
  const out: MappedRow[] = [];
  for (let index = opts.headerRow + 1; index < grid.length; index++) {
    if (opts.skip?.has(index)) continue;
    const cells = grid[index];
    const pick = (f: Field) => {
      const edited = opts.edits?.[index]?.[f];
      if (edited !== undefined) return clean(edited);
      return opts.fields
        .map((g, i) => (g === f ? clean(cells[i]) : ""))
        .filter(Boolean)
        .join(f === "address" ? ", " : " ");
    };
    const no = pick("registryNo");
    const name = [pick("fullName"), pick("firstName")].filter(Boolean).join(" ");
    if (!cells.some((c) => clean(c)) && !opts.edits?.[index]) continue;
    // Totals and blank separator lines at the bottom of a register are not members.
    if (!name && !opts.update && /^(total|totaluri|osszesen|összesen)/i.test(normalizeSearch(cells.join(" ")))) continue;
    const shares = combineShares(pick("shares"), pick("sharesOl"), pick("sharesAri"));
    const birthRaw = pick("birthDate");
    const statusRaw = pick("status");
    const email = pick("email");
    const r: MappedRow = {
      index,
      registryNo: /^\d{1,7}$/.test(no) ? Number(no) : null,
      fullName: name,
      locality: pick("locality") || null,
      address: pick("address") || null,
      phone: pick("phone") || null,
      email: email || null,
      status: opts.egalitarian ? null : statusRaw ? parseStatus(statusRaw) : null,
      shares,
      birthDate: birthRaw || null,
      units: 0,
      errors: [],
      warnings: [],
    };
    if (no && (r.registryNo === null || r.registryNo < 1)) r.errors.push(i18nKey("Nr. registru nu e un număr"));
    if (opts.update && r.registryNo === null && !no) r.errors.push(i18nKey("Lipsește Nr. registru"));
    if (!opts.update && r.fullName.length < 2) r.errors.push(i18nKey("Lipsește numele"));
    if (opts.update && r.fullName && r.fullName.length < 2) r.errors.push(i18nKey("Lipsește numele"));
    if (r.fullName.length > 160 || (r.locality?.length ?? 0) > 120 || (r.address?.length ?? 0) > 240 || (r.phone?.length ?? 0) > 40)
      r.errors.push(i18nKey("Text prea lung într-o celulă"));
    if (birthRaw && !parseBirthDate(birthRaw)) r.errors.push(i18nKey("Data nașterii nu e validă"));
    if (email && (!validEmail(email) || email.length > 160)) r.errors.push(i18nKey("Emailul nu e valid"));
    if (!opts.egalitarian && statusRaw && r.status === null) r.errors.push(i18nKey("Stare necunoscută (Activ, Decedat, Succesiune în curs, Suspendat)"));
    if (opts.update) {
      // Shares change only through their act (inheritance, transfer, correction), never from a spreadsheet update.
    } else if (!opts.egalitarian && opts.fields.filter((f) => f === "shares").length > 1)
      r.errors.push(i18nKey("„Cotă” e aleasă la mai multe coloane; alegeți-o la una singură"));
    else if (!opts.egalitarian) {
      const u = shares ? parseShare(shares) : null;
      if (!shares) r.errors.push(i18nKey("Lipsește cota"));
      else if (u === null) r.errors.push(i18nKey("Cota nu e un număr"));
      else if (u === 0) r.warnings.push(i18nKey("Cotă zero"));
      r.units = u ?? 0;
    }
    out.push(r);
  }
  // Duplicates: the same register number twice (or one already used in the commons) is an error; the same name and
  // locality twice is only a warning (two people can share a name).
  const byNo = new Map<number, number>();
  const byName = new Map<string, number>();
  for (const r of out) {
    if (r.registryNo !== null) byNo.set(r.registryNo, (byNo.get(r.registryNo) ?? 0) + 1);
    const k = `${normalizeSearch(r.fullName)}|${normalizeSearch(r.locality)}`;
    if (r.fullName) byName.set(k, (byName.get(k) ?? 0) + 1);
  }
  if (opts.update) {
    for (const r of out) if (r.registryNo !== null && (byNo.get(r.registryNo) ?? 0) > 1) r.errors.push(i18nKey("Nr. registru apare de mai multe ori"));
    return out;
  }
  const index = opts.existing ? indexByName(opts.existing) : null;
  const byExistingNo = new Map((opts.existing ?? []).map((p) => [p.registryNo, p]));
  for (const r of out) {
    if (index && r.fullName) {
      const sameNo = r.registryNo !== null ? byExistingNo.get(r.registryNo) : undefined;
      const m = sameNo && samePerson(r, sameNo) ? { member: sameNo, identical: samePerson(r, sameNo)?.identical ?? false } : findExisting(r, index);
      if (m) r.duplicateOf = { registryNo: m.member.registryNo, fullName: m.member.fullName, identical: m.identical };
    }
    if (r.registryNo !== null && (byNo.get(r.registryNo) ?? 0) > 1) r.errors.push(i18nKey("Nr. registru apare de mai multe ori"));
    // A row that repeats the member already holding its number is a duplicate (the user decides), not a numbering error.
    const holder = r.registryNo !== null ? byExistingNo.get(r.registryNo) : undefined;
    if (r.registryNo !== null && (opts.existingNos?.has(r.registryNo) || holder) && !(holder && r.duplicateOf?.registryNo === holder.registryNo))
      r.errors.push(i18nKey("Nr. registru există deja în obște"));
    if (r.fullName && (byName.get(`${normalizeSearch(r.fullName)}|${normalizeSearch(r.locality)}`) ?? 0) > 1)
      r.warnings.push(i18nKey("Același nume și localitate apar de mai multe ori"));
  }
  // The same person typed twice in the file (every column both rows fill is the same, shares included): the later row is
  // a repeat, left out by default like a member already in the register.
  const seen = indexByName<MappedRow>([]);
  for (const r of out) {
    if (!r.fullName) continue;
    const k = nameKeyOf(r.fullName);
    const earlier = (seen.get(k) ?? []).find((p) => samePerson(r, p)?.identical && p.units === r.units);
    if (earlier) r.repeatOfRow = earlier.index + 1;
    else seen.set(k, [...(seen.get(k) ?? []), r]);
  }
  return out;
}

/** Splits pasted text (Excel, CSV) into a grid: tab first, then semicolon, then comma. */
export function gridFromText(text: string): string[][] {
  const lines = text.split(/\r?\n/).filter((l) => l.trim());
  const sep = lines.some((l) => l.includes("\t")) ? "\t" : lines.some((l) => l.includes(";")) ? ";" : ",";
  return lines.map((l) => splitCsvLine(l, sep));
}

/** One CSV line, with "quoted, values" and doubled quotes. */
export function splitCsvLine(line: string, sep: string): string[] {
  const out: string[] = [];
  let cur = "";
  let q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) {
      if (c === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (c === '"') q = false;
      else cur += c;
    } else if (c === '"' && cur.trim() === "") {
      q = true;
      cur = "";
    } else if (c === sep) {
      out.push(cur.trim());
      cur = "";
    } else cur += c;
  }
  out.push(cur.trim());
  return out;
}
