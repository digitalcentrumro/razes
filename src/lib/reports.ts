/**
 * Ready-made reports (Rapoarte page and its Excel exports), computed from data the app already keeps. Pure, so the page,
 * the export and the tests share one definition of every number.
 */

export type ReportMember = {
  id: string;
  registryNo: number;
  fullName: string;
  locality: string | null;
  address: string | null;
  phone: string | null;
  email: string | null;
  status: string;
  units: number;
  deathDate: string | null;
};

const placeKey = (s: string | null) => (s ?? "").trim().toLocaleLowerCase("ro");
const byNo = <T extends { registryNo: number }>(a: T, b: T) => a.registryNo - b.registryNo;

/** Members and shares per village (members without a village last). */
export function byLocality(members: ReportMember[]) {
  const total = members.reduce((a, m) => a + m.units, 0);
  const groups = new Map<string, { locality: string | null; members: number; holders: number; units: number }>();
  for (const m of members) {
    const k = placeKey(m.locality);
    const g = groups.get(k) ?? { locality: m.locality?.trim() || null, members: 0, holders: 0, units: 0 };
    g.members++;
    if (m.units > 0) g.holders++;
    g.units += m.units;
    groups.set(k, g);
  }
  return [...groups.values()]
    .map((g) => ({ ...g, pct: total ? (g.units / total) * 100 : 0 }))
    .sort((a, b) => (a.locality === null ? 1 : b.locality === null ? -1 : b.units - a.units || a.locality.localeCompare(b.locality, "ro")));
}

/** Shares still held by deceased members or in a succession: inheritances to record. */
export function successionsToRecord(members: ReportMember[]) {
  return members.filter((m) => (m.status === "deceased" || m.status === "succession") && m.units > 0).sort(byNo);
}

export type MissingField = "locality" | "address" | "phone";

/** Members without a village, an address or a phone (convocations by post and by phone need them). */
export function missingData(members: ReportMember[]) {
  const rows = members
    .map((m) => ({
      ...m,
      missing: (["locality", "address", "phone"] as MissingField[]).filter((f) => !m[f]?.trim()),
    }))
    .filter((m) => m.missing.length > 0)
    .sort(byNo);
  const count = (f: MissingField) => rows.filter((r) => r.missing.includes(f)).length;
  return { rows, locality: count("locality"), address: count("address"), phone: count("phone") };
}

export type ReportAssembly = { id: string; title: string; heldAt: string };
export type RollEntry = { assemblyId: string; commonerId: string; presence: string };

/**
 * Attendance at the last closed assemblies (at most `last`): presence per assembly, and the members on the register now
 * who were on the attendance list of at least one of them and never came (in person or by proxy).
 */
export function attendance(members: ReportMember[], closed: ReportAssembly[], roll: RollEntry[], last = 5) {
  const recent = [...closed].sort((a, b) => b.heldAt.localeCompare(a.heldAt)).slice(0, last);
  const ids = new Set(recent.map((a) => a.id));
  const entries = roll.filter((r) => ids.has(r.assemblyId));
  const perAssembly = recent.map((a) => {
    const list = entries.filter((r) => r.assemblyId === a.id);
    const present = list.filter((r) => r.presence !== "absent").length;
    return { ...a, total: list.length, present, pct: list.length ? (present / list.length) * 100 : 0 };
  });
  const listed = new Map<string, { lists: number; came: number }>();
  for (const r of entries) {
    const s = listed.get(r.commonerId) ?? { lists: 0, came: 0 };
    s.lists++;
    if (r.presence !== "absent") s.came++;
    listed.set(r.commonerId, s);
  }
  const neverCame = members
    .filter((m) => m.units > 0)
    .map((m) => ({ ...m, lists: listed.get(m.id)?.lists ?? 0, came: listed.get(m.id)?.came ?? 0 }))
    .filter((m) => m.lists > 0 && m.came === 0)
    .sort(byNo);
  return { assemblies: perAssembly, neverCame };
}

export type MoneyAllocation = { year: number; distributionId: string; commonerId: string; amount: number; tax: number; net: number };

/** Dividends per year: gross, tax withheld and net paid, for the accountant (most recent year first). */
export function dividendsByYear(allocs: MoneyAllocation[]) {
  const years = new Map<number, { year: number; distributions: Set<string>; recipients: Set<string>; gross: number; tax: number; net: number }>();
  for (const a of allocs) {
    const y = years.get(a.year) ?? { year: a.year, distributions: new Set(), recipients: new Set(), gross: 0, tax: 0, net: 0 };
    y.distributions.add(a.distributionId);
    y.recipients.add(a.commonerId);
    y.gross += a.amount;
    y.tax += a.tax;
    y.net += a.net;
    years.set(a.year, y);
  }
  const round = (n: number) => Math.round(n * 100) / 100;
  return [...years.values()]
    .sort((a, b) => b.year - a.year)
    .map((y) => ({
      year: y.year,
      distributions: y.distributions.size,
      recipients: y.recipients.size,
      gross: round(y.gross),
      tax: round(y.tax),
      net: round(y.net),
    }));
}

/** One line per member for a year's dividends (the accountant's per-person statement). */
export function dividendsPerMember(allocs: MoneyAllocation[], year: number) {
  const per = new Map<string, { commonerId: string; gross: number; tax: number; net: number }>();
  for (const a of allocs) {
    if (a.year !== year) continue;
    const p = per.get(a.commonerId) ?? { commonerId: a.commonerId, gross: 0, tax: 0, net: 0 };
    p.gross += a.amount;
    p.tax += a.tax;
    p.net += a.net;
    per.set(a.commonerId, p);
  }
  return [...per.values()].map((p) => ({
    ...p,
    gross: Math.round(p.gross * 100) / 100,
    tax: Math.round(p.tax * 100) / 100,
    net: Math.round(p.net * 100) / 100,
  }));
}
