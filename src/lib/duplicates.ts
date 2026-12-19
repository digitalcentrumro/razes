import { parseBirthDate } from "@/lib/domain/egalitarian";
import { normalizeSearch } from "@/lib/search";

/**
 * Duplicate detection for the member register, shared by the import (new rows against the members already in the
 * commons) and the "Verifică duplicatele" check on the Membri page. Pure, so both sides and the tests use the same rules.
 *
 * Two entries are the same person when their names match (diacritics, case, punctuation and word order ignored) and
 * their villages match. A different birth date, phone or email that both entries have means two people who share a
 * name (common in a village), so they are not duplicates. "identical" means every field both entries fill is the same.
 */
export type PersonLike = {
  registryNo?: number | null;
  fullName: string;
  locality?: string | null;
  address?: string | null;
  phone?: string | null;
  email?: string | null;
  birthDate?: string | null;
};

export function nameKey(name: string | null | undefined): string {
  return normalizeSearch(name)
    .replace(/[^a-z0-9 ]+/g, " ")
    .split(" ")
    .filter(Boolean)
    .sort()
    .join(" ");
}

const placeKey = (s: string | null | undefined) =>
  normalizeSearch(s)
    .replace(/[^a-z0-9 ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
const phoneKey = (s: string | null | undefined) => {
  const d = (s ?? "").replace(/\D/g, "");
  return d.startsWith("40") && d.length === 11 ? `0${d.slice(2)}` : d;
};
const dateKey = (s: string | null | undefined) => parseBirthDate(s ?? null) ?? "";

/** Fields compared once names and villages match: a conflict in any of them means two different people. */
const DISTINGUISHING: ((p: PersonLike) => string)[] = [(p) => dateKey(p.birthDate), (p) => phoneKey(p.phone), (p) => normalizeSearch(p.email)];

export type Match = { identical: boolean };

/** Null when the two entries are different people. */
export function samePerson(a: PersonLike, b: PersonLike): Match | null {
  if (!nameKey(a.fullName) || nameKey(a.fullName) !== nameKey(b.fullName)) return null;
  if (placeKey(a.locality) !== placeKey(b.locality)) return null;
  for (const f of DISTINGUISHING) {
    const x = f(a);
    const y = f(b);
    if (x && y && x !== y) return null;
  }
  const fields = [...DISTINGUISHING, (p: PersonLike) => placeKey(p.address)];
  const identical = fields.every((f) => f(a) === f(b));
  return { identical };
}

/** Index of the members already in the commons, by name, for matching many incoming rows quickly. */
export function indexByName<T extends PersonLike>(people: T[]): Map<string, T[]> {
  const m = new Map<string, T[]>();
  for (const p of people) {
    const k = nameKey(p.fullName);
    if (!k) continue;
    m.set(k, [...(m.get(k) ?? []), p]);
  }
  return m;
}

/** The existing member an incoming row repeats, preferring an identical one. */
export function findExisting<T extends PersonLike>(row: PersonLike, index: Map<string, T[]>): { member: T; identical: boolean } | null {
  let best: { member: T; identical: boolean } | null = null;
  for (const p of index.get(nameKey(row.fullName)) ?? []) {
    const m = samePerson(row, p);
    if (m && (!best || (m.identical && !best.identical))) best = { member: p, identical: m.identical };
  }
  return best;
}

/**
 * Groups of members in the register that look like the same person, in register order. In each group the first entry
 * (lowest number) is the one to keep; the others are the suspected duplicates.
 */
export function duplicateGroups<T extends PersonLike & { registryNo: number }>(people: T[]): { members: T[]; identical: boolean }[] {
  const out: { members: T[]; identical: boolean }[] = [];
  for (const same of indexByName([...people].sort((a, b) => a.registryNo - b.registryNo)).values()) {
    if (same.length < 2) continue;
    const used = new Set<T>();
    for (const first of same) {
      if (used.has(first)) continue;
      const group = [first];
      let identical = true;
      for (const other of same) {
        if (other === first || used.has(other)) continue;
        const m = samePerson(first, other);
        if (!m) continue;
        group.push(other);
        identical &&= m.identical;
      }
      if (group.length > 1) {
        for (const g of group) used.add(g);
        out.push({ members: group, identical });
      }
    }
  }
  return out.sort((a, b) => a.members[0].registryNo - b.members[0].registryNo);
}
