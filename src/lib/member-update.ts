import { i18nKey } from "@/i18n/ro";
import { isAdultOn, parseBirthDate } from "@/lib/domain/egalitarian";
import type { ImportStatus } from "@/lib/import-map";

/**
 * "Actualizez membrii existenți": a spreadsheet row finds its member by register number and fills in (or, if asked,
 * corrects) name, village, address, phone, email, birth date and state. Pure, so the dialog's preview and the server
 * apply exactly the same rules. An empty cell never erases anything; shares are never changed here.
 */
export type UpdatableField = "fullName" | "locality" | "address" | "phone" | "email" | "birthDate" | "status";

export const UPDATE_FIELD_LABEL: Record<UpdatableField, string> = {
  fullName: i18nKey("Nume"),
  locality: i18nKey("Localitate"),
  address: i18nKey("Adresă"),
  phone: i18nKey("Telefon"),
  email: i18nKey("Email"),
  birthDate: i18nKey("Data nașterii"),
  status: i18nKey("Stare"),
};

export type SheetRow = {
  registryNo: number | null;
  fullName?: string | null;
  locality?: string | null;
  address?: string | null;
  phone?: string | null;
  email?: string | null;
  birthDate?: string | null;
  status?: ImportStatus | null;
};

export type Member = {
  id: string;
  registryNo: number;
  fullName: string;
  locality: string | null;
  address: string | null;
  phone: string | null;
  email: string | null;
  birthDate: string | null;
  status: string;
  units: number;
};

export type Change = {
  field: UpdatableField;
  from: string | null;
  to: string;
  /** Why a different value was kept even though replacing was allowed. */
  note?: string;
};
export type PlannedUpdate = {
  registryNo: number | null;
  member: Member | null;
  changes: Change[];
  /** Values that differ from the register but were kept, because only empty fields are filled. */
  kept: Change[];
  error?: string;
};

const norm = (f: UpdatableField, v: string | null | undefined): string => {
  const s = (v ?? "").replace(/\s+/g, " ").trim();
  if (f === "phone") return s.replace(/[^\d+]/g, "");
  if (f === "email") return s.toLowerCase();
  if (f === "birthDate") return parseBirthDate(s) ?? s;
  return s;
};

export function planUpdates(rows: SheetRow[], members: Member[], opts: { overwrite: boolean; egalitarian: boolean; today?: string }): PlannedUpdate[] {
  const today = opts.today ?? new Date().toISOString().slice(0, 10);
  const byNo = new Map(members.map((m) => [m.registryNo, m]));
  const fields: UpdatableField[] = ["fullName", "locality", "address", "phone", "email", "birthDate", ...(opts.egalitarian ? [] : (["status"] as const))];
  return rows.map((row) => {
    const member = row.registryNo !== null ? (byNo.get(row.registryNo) ?? null) : null;
    const plan: PlannedUpdate = { registryNo: row.registryNo, member, changes: [], kept: [] };
    if (!member) {
      plan.error = i18nKey("Nu există în registru un membru cu acest număr");
      return plan;
    }
    for (const f of fields) {
      const raw = row[f];
      if (raw == null || String(raw).trim() === "") continue;
      let to = f === "birthDate" ? (parseBirthDate(String(raw)) ?? String(raw).trim()) : String(raw).replace(/\s+/g, " ").trim();
      // A member who still holds shares is "in succession"; "deceased" comes from recording the inheritance.
      if (f === "status" && to === "deceased" && member.units > 0) to = "succession";
      const from = (member[f] as string | null) ?? null;
      if (norm(f, from) === norm(f, to)) continue;
      // Egalitarian commons: a birth date that would move someone on or off the table (18 years) needs the act of
      // admission or exit, from the member's page; the spreadsheet does not change who holds a right.
      if (opts.egalitarian && f === "birthDate" && !["deceased", "exited"].includes(member.status) && parseBirthDate(to)) {
        const onTable = member.units > 0;
        if (isAdultOn(parseBirthDate(to), today) !== onTable) {
          plan.kept.push({
            field: f,
            from,
            to,
            note: onTable
              ? i18nKey("cu această dată ar fi minor; ieșirea de pe tabel se face din pagina membrului")
              : i18nKey("cu această dată ar fi major; intrarea pe tabel se face din pagina membrului sau din tabelul anual"),
          });
          continue;
        }
      }
      if (from && norm(f, from) && !opts.overwrite) plan.kept.push({ field: f, from, to });
      else plan.changes.push({ field: f, from, to });
    }
    return plan;
  });
}
