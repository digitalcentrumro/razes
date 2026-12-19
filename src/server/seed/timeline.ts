/**
 * The example commons are written as a timeline: a list of dated events (what was recorded, when, by whom) that
 * demo.ts replays in order, so every attendance list and every distribution is made on the register as it stood that
 * day, and every change, assembly and journal line carries the date and author it would have in a real commons.
 * Pure (no DB): the plans can be unit-tested.
 */

export type Role = "president" | "secretary" | "accountant" | "auditor";
export type Doc = { docType?: string; docNumber?: string; docDate?: string; docIssuer?: string; notes?: string };
export type Agenda = { title: string; majority: "simple" | "absolute" | "two_thirds" };
/** An heir is either a member already on the register (`no`) or a new person (`name`). */
export type HeirRef = { no?: number; name?: string; q: string };
export type SeedMember = {
  fullName: string;
  locality: string | null;
  address: string | null;
  phone: string | null;
  email?: string | null;
  birthDate?: string | null;
  status?: "active" | "minor";
  units: number;
  notes?: string;
};

export type SeedEvent = { at: string; by: Role } & (
  | { type: "import"; date: string; doc: Doc; summary: string }
  | { type: "inheritance"; no: number; deathDate: string; doc: Doc; heirs: HeirRef[] }
  /** `part` of what the member holds that day; to a member (`to`) or to a new person (`toName`). */
  | { type: "transfer"; from: number; to?: number; toName?: string; part: number; date: string; doc: Doc }
  | { type: "correction"; no: number; addUnits: number; date: string; doc: Doc }
  /** Undoes the change recorded just before (a mistake), dated `date`. */
  | { type: "reverseLast"; date: string }
  | { type: "status"; no: number; status: "succession" | "suspended"; deathDate?: string; notes: string }
  | { type: "admission"; nos: number[]; date: string; doc: Doc }
  | { type: "removal"; no: number; reason: "death" | "renounce"; date: string; doc: Doc }
  | {
      type: "assembly";
      title: string;
      kind: "ordinary" | "extraordinary";
      call: "first" | "second";
      heldAt: string;
      location: string;
      agenda: Agenda[];
      /** Present for assemblies already held: share of members who came, probability of a "for" per agenda item. */
      held?: { turnout: number; pFor: number[]; chair: string; secretary: string; closedAt: string };
    }
  | {
      type: "distribution";
      title: string;
      kind: "wood" | "money";
      total?: number;
      /** Equal distributions: the total is this much per member on the table that day. */
      perMember?: number;
      basis: "shares" | "equal";
      cap?: number;
      taxPct?: number;
      decidedBy: string;
      /** Approved (final) at this moment; absent = still a proposal. */
      finalAt?: string;
      /** Handed over / paid between these dates (only the ones already past), to this share of members. */
      deliver?: { from: string; to: string; rate: number };
    }
  | { type: "journal"; action: string; entity: string; data?: Record<string, unknown> }
);

export type Team = Record<Role, { name: string; jobTitle: string }> & { invitee: { email: string; jobTitle: string } };

/* ───────────── dates ───────────── */

export const pad = (n: number) => String(n).padStart(2, "0");
export const iso = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`;
export const roDate = (isoDate: string) => isoDate.split("-").reverse().join(".");
export const huDate = (isoDate: string) => `${isoDate.replaceAll("-", ". ")}.`;
export const addDays = (isoDate: string, days: number) =>
  new Date(Date.parse(`${isoDate.slice(0, 10)}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
export const daysBetween = (a: string, b: string) => Math.round((Date.parse(b.slice(0, 10)) - Date.parse(a.slice(0, 10))) / 86_400_000);

/** Last Sunday of a month (summer time runs from the last Sunday of March to the last Sunday of October). */
const lastSunday = (y: number, m: number) => {
  const last = new Date(Date.UTC(y, m, 0));
  return iso(y, m, last.getUTCDate() - last.getUTCDay());
};

/** Romanian wall-clock time as an ISO timestamp. */
export function at(date: string, time = "10:15") {
  const d = date.slice(0, 10);
  const y = Number(d.slice(0, 4));
  const summer = d >= lastSunday(y, 3) && d < lastSunday(y, 10);
  return `${d}T${time}:00${summer ? "+03:00" : "+02:00"}`;
}

/** The yearly general assembly: third Sunday of March. */
export function agDate(year: number) {
  const first = new Date(Date.UTC(year, 2, 1)).getUTCDay();
  return iso(year, 3, 1 + ((7 - first) % 7) + 14);
}

/** Year of the last general assembly already held on `today`. */
export const lastAgYear = (today: string) => (agDate(Number(today.slice(0, 4))) <= today ? Number(today.slice(0, 4)) : Number(today.slice(0, 4)) - 1);

/** A day between `from` and `to` (inclusive), `frac` of the way. */
export const within = (from: string, to: string, frac: number) => addDays(from, Math.round(Math.max(0, daysBetween(from, to)) * frac));

/**
 * Tax withheld from money paid to members, by the year it is paid (dividend rate: 8 % in 2023–2024, 10 % in 2025,
 * 16 % from 2026). One place to change if a commons' distributions are taxed otherwise.
 */
export const dividendTax = (paidYear: number) => (paidYear >= 2026 ? 16 : paidYear === 2025 ? 10 : paidYear >= 2023 ? 8 : 5);

/** Demo e-mail addresses: a reserved domain, so nothing can ever reach a real person. */
export function exampleEmail(fullName: string, n: number) {
  const parts = fullName.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().split(/\s+/).filter(Boolean);
  return `${parts.reverse().join(".")}${n % 3 === 0 ? n % 100 : ""}@example.com`;
}
