import "server-only";
import { z } from "zod";
import { EGAL_UNIT, isAdultOn, parseBirthDate } from "@/lib/domain/egalitarian";
import { parseShare } from "@/lib/domain/shares";
import { DomainError } from "./repo";

/** One member row as the in-app import and the assisted import (admin) both send it. */
export const importRowSchema = z.object({
  registryNo: z.number().int().positive().nullable().optional(),
  fullName: z.string().trim().min(2).max(160),
  locality: z.string().trim().max(120).nullable().optional(),
  address: z.string().trim().max(240).nullable().optional(),
  phone: z.string().trim().max(40).nullable().optional(),
  email: z.string().trim().max(160).email().nullable().optional().or(z.literal("")),
  status: z.enum(["active", "deceased", "succession", "suspended"]).nullable().optional(),
  shares: z.string().trim().optional().default(""),
  birthDate: z.string().trim().max(20).nullable().optional(),
});

export type ImportRowInput = z.output<typeof importRowSchema>;

const today = () => new Date().toISOString().slice(0, 10);

/** Units and status for one row: a share in share-based commons; one equal right (or minor, not yet on the table) in egalitarian ones. */
export function toImportRow(r: ImportRowInput, n: number | null, egalitarian: boolean) {
  const birthDate = parseBirthDate(r.birthDate);
  if (r.birthDate && !birthDate)
    throw n === null
      ? new DomainError("Data nașterii „{value}” nu este validă (ex. 14.03.1962).", { value: r.birthDate })
      : new DomainError("Rândul {n}: data nașterii „{value}” nu este validă (ex. 14.03.1962).", { n, value: r.birthDate });
  if (egalitarian) {
    const adult = isAdultOn(birthDate, today());
    return { ...r, email: r.email || null, birthDate, units: adult ? EGAL_UNIT : 0, status: adult ? ("active" as const) : ("minor" as const) };
  }
  const units = parseShare(r.shares);
  if (units === null)
    throw n === null
      ? new DomainError("Cota nu este un număr valid.")
      : new DomainError("Rândul {n}: cota „{value}” nu este un număr valid.", { n, value: r.shares });
  return { ...r, email: r.email || null, status: r.status ?? "active", birthDate, units };
}
