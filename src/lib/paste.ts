import { i18nKey } from "@/i18n/ro";
import { parseBirthDate } from "@/lib/domain/egalitarian";

export type PastedRow = {
  registryNo: number | null;
  fullName: string;
  locality: string | null;
  address: string | null;
  shares: string;
  /** Raw birth date as pasted (egalitarian commons); validated with parseBirthDate. */
  birthDate: string | null;
  error?: string;
  line: number;
};

const HEADER =
  /^(nr|nume|name|localitate|cot|drept|stânjen|stanjen|adres|data|născut|nascut|sorszám|sz\.|név|nev|település|helység|arány|rész|öl|cím|születés)/i;
const DATE = /^(\d{4}-\d{1,2}-\d{1,2}|\d{1,2}[./-]\d{1,2}[./-]\d{4})$/;

function splitLine(line: string) {
  if (line.includes("\t")) return line.split("\t");
  if (line.includes(";")) return line.split(";");
  // comma-separated only when commas are not decimals ("Pop Ion, Arini, 2,5" is ambiguous → prefer last numeric token)
  return line.split(/,(?=\s*\D)|,(?=\s*\d+(?:[.,]\d+)?\s*$)/);
}

/**
 * Parse a member list pasted from Excel / Google Sheets / CSV.
 * `egalitarian`: no share column (one equal right each); an optional birth-date column is recognised in any position.
 */
export function parsePasted(text: string, opts: { egalitarian?: boolean } = {}): PastedRow[] {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trimEnd())
    .filter((l) => l.trim().length > 0);
  const out: PastedRow[] = [];
  lines.forEach((raw, idx) => {
    const cells = splitLine(raw).map((c) => c.trim().replace(/^"|"$/g, ""));
    if (
      idx === 0 &&
      cells.some((c) => HEADER.test(c)) &&
      !cells.some((c) => /^\d+([.,]\d+)?$/.test(c) && Number(c.replace(",", ".")) > 0 && cells.length > 1 && c === cells[cells.length - 1])
    )
      return;
    let registryNo: number | null = null;
    const rest = [...cells];
    if (rest.length > 2 && /^\d{1,5}$/.test(rest[0])) registryNo = Number(rest.shift());
    const dateIdx = rest.findIndex((c) => DATE.test(c));
    const birthDate = dateIdx >= 0 ? rest.splice(dateIdx, 1)[0] : null;
    let shareIdx = -1;
    if (!opts.egalitarian)
      for (let i = rest.length - 1; i >= 0; i--) {
        if (/^\d+([.,]\d+)?$/.test(rest[i].replace(/\s/g, ""))) {
          shareIdx = i;
          break;
        }
      }
    const shares = shareIdx >= 0 ? rest.splice(shareIdx, 1)[0].replace(/\s/g, "") : "";
    const [fullName = "", locality = "", ...addr] = rest.filter((c) => c.length > 0);
    const row: PastedRow = {
      registryNo,
      fullName,
      locality: locality || null,
      address: addr.join(", ") || null,
      shares,
      birthDate,
      line: idx + 1,
    };
    if (fullName.length < 2) row.error = i18nKey("Lipsește numele");
    else if (!opts.egalitarian && !shares) row.error = i18nKey("Lipsește cota");
    else if (birthDate && !parseBirthDate(birthDate)) row.error = i18nKey("Data nașterii nu e validă");
    out.push(row);
  });
  return out;
}
