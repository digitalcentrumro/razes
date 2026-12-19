import { EGAL_UNIT } from "@/lib/domain/egalitarian";
import { FIRST, LAST_VN, rng, VILLAGES_VN } from "./names";
import {
  type Agenda,
  addDays,
  agDate,
  at,
  dividendTax,
  exampleEmail,
  iso,
  lastAgYear,
  roDate,
  type SeedEvent,
  type SeedMember,
  type Team,
  within,
} from "./timeline";

/**
 * Example of an egalitarian commons (obște de moșneni devălmașă, Vrancea style): every member on the owners' table
 * holds one equal right from age 18; the table is updated every year and filed at the court. Built relative to
 * `today`, with four years of table: filed in Y-3, then deaths every year, entries at 18 at every assembly, firewood
 * and money shared equally, and this year's work still to do. Romanian in every UI language: these obști keep their
 * records in Romanian. Summaries stay the templates of i18n/summary.ts.
 */
export type EgalMember = SeedMember & { birthDate: string; status: "active" | "minor" };

export type EgalPlan = {
  year: number;
  /** Year of the last general assembly already held. */
  lastAssemblyYear: number;
  onboarding: string;
  orgName: string;
  legalName: string;
  county: string;
  locality: string;
  registryInfo: string;
  forestOffice: string;
  shareUnit: string;
  members: EgalMember[];
  importDoc: { docType: string; docNumber: string; docDate: string; docIssuer: string };
  /** Indexes into `members`, admitted last year after turning 18. */
  admission: { indexes: number[]; date: string; doc: { docType: string; docNumber: string; docDate: string } };
  /** This year's deaths (indexes into `members`). */
  deaths: { index: number; deathDate: string; docNumber: string; docIssuer: string }[];
  /** Deaths of the earlier years, by year. */
  pastDeaths: Record<number, { index: number; deathDate: string }[]>;
  renunciation: { index: number; date: string; docNumber: string; notes: string };
  /** Two members with the same name: an exit was once recorded on the wrong one and undone. */
  homonyms: [number, number];
  location: string;
  closedAssembly: { title: string; heldAt: string; agenda: Agenda[]; chair: string; secretary: string };
  nextAssembly: { title: string; heldAt: string; agenda: Agenda[] };
  wood: { title: string; perMember: number; decidedBy: string };
  team: Team;
  events: SeedEvent[];
};

export const EGAL_ADULTS = 320;
export const EGAL_ADMITTED_LAST_YEAR = 5;
export const EGAL_MINORS = 14;
export const EGAL_TURNING_18 = 6;
/** Minors when the table was filed, admitted at the assembly two years ago. */
export const EGAL_ADMITTED_TWO_YEARS_AGO = 4;
const DEATHS_NOW = [8, 37, 64, 102, 151, 203, 276];
const DEATHS_PAST = { 3: [118, 189], 2: [15, 90, 177], 1: [52, 130, 221, 300, 260] } as Record<number, number[]>;
const HOMONYM: [number, number] = [260, 261];
const RENOUNCE_INDEX = 245;
const OLD = new Set([...DEATHS_NOW, ...Object.values(DEATHS_PAST).flat()]);
const CIVIL = "Primăria comunei Valea Zăbalei, starea civilă";
const DEATH_DOC = "Certificat de deces";

const TEAM: Team = {
  president: { name: "Bălan Constantin", jobTitle: "Președinte" },
  secretary: { name: "Ursache Maria", jobTitle: "Secretar" },
  accountant: { name: "Neagu Elena", jobTitle: "Contabil" },
  auditor: { name: "Toma Vasile", jobTitle: "Cenzor" },
  invitee: { email: "munteanu.ion", jobTitle: "Pădurar" },
};

export function egalitarianPlan(today: string): EgalPlan {
  const Y = Number(today.slice(0, 4));
  const L = lastAgYear(today);
  const A = (y: number) => agDate(y);
  const r = rng(20260412);
  const pick = <T>(a: T[]) => a[Math.floor(r() * a.length)];
  const person = (birthDate: string, status: EgalMember["status"]): EgalMember => {
    const village = pick(VILLAGES_VN);
    return {
      fullName: `${pick(LAST_VN)} ${pick(FIRST)}`,
      locality: village,
      address: `${village} nr. ${1 + Math.floor(r() * 420)}`,
      phone: status === "active" && r() < 0.5 ? `07${Math.floor(20000000 + r() * 79999999)}` : null,
      birthDate,
      status,
      units: 0,
    };
  };

  // 320 adults on the table (adults already when it was filed, in Y-3), born 1932 – (Y-22); the ones who die are the oldest.
  const members: EgalMember[] = Array.from({ length: EGAL_ADULTS }, (_, i) => {
    const y = OLD.has(i) ? 1932 + Math.floor(r() * 9) : i === RENOUNCE_INDEX ? 1979 : 1932 + Math.floor(r() * (Y - 22 - 1932 + 1));
    return person(iso(y, 1 + Math.floor(r() * 12), 1 + Math.floor(r() * 28)), "active");
  });
  // Five young people born early in Y-19: listed as minors, admitted at last year's assembly.
  for (let i = 0; i < EGAL_ADMITTED_LAST_YEAR; i++) members.push(person(iso(Y - 19, 1 + (i % 2), 3 + i * 5), "minor"));
  // Fourteen minors still waiting: six turn 18 this year, the rest in the next two years.
  const turning: [number, number][] = [
    [1, 14],
    [2, 3],
    [3, 21],
    [4, 9],
    [11, 30],
    [12, 28],
  ];
  for (const [m, d] of turning) members.push(person(iso(Y - 18, m, d), "minor"));
  for (let i = 0; i < EGAL_MINORS - EGAL_TURNING_18; i++) members.push(person(iso(i < 4 ? Y - 17 : Y - 16, 1 + ((i * 5) % 12), 2 + i * 3), "minor"));
  // Four born early in Y-20: 17 when the table was filed, admitted at the assembly of Y-2.
  const twoYearsAgo = members.length;
  for (let i = 0; i < EGAL_ADMITTED_TWO_YEARS_AGO; i++) members.push(person(iso(Y - 20, 1 + (i % 2), 6 + i * 6), "minor"));
  for (const m of members.slice(EGAL_ADULTS)) m.notes = "Urmaș de moșnean; intră pe tabel la 18 ani, prin hotărârea adunării generale.";
  // Homonyms, as in every village: same name, different birth date.
  const [h1, h2] = HOMONYM;
  members[h2].fullName = members[h1].fullName;
  members[h1].notes = `Omonim cu nr. ${h2 + 1} (născut ${roDate(members[h2].birthDate)}, ${members[h2].locality}). Verificați data nașterii la orice act.`;
  members[h2].notes = `Omonim cu nr. ${h1 + 1} (născut ${roDate(members[h1].birthDate)}, ${members[h1].locality}). Verificați data nașterii la orice act.`;
  // A few of the younger members gave an e-mail address.
  const c = rng(20261217);
  for (const [i, m] of members.entries())
    if (m.status === "active" && m.phone && Number(m.birthDate.slice(0, 4)) > 1965 && c() < 0.3) m.email = exampleEmail(m.fullName, i + 1);
  for (const m of members) m.units = m.status === "active" ? EGAL_UNIT : 0;

  const O = iso(Y - 3, 4, 24);
  const importDoc = {
    docType: "Tabelul nominal al membrilor depus la judecătorie",
    docNumber: `7/${Y - 3}`,
    docDate: iso(Y - 3, 4, 10),
    docIssuer: "Judecătoria Focșani",
  };
  const closedHeld = A(L);
  // This year's deaths: between the day after the last assembly (at the earliest 1 January) and today.
  const start = [addDays(closedHeld, 1), iso(Y, 1, 1)].sort()[1];
  const end = today < start ? start : today;
  const deaths = DEATHS_NOW.map((index, k) => ({
    index,
    deathDate: within(start, end, (k + 0.5) / DEATHS_NOW.length),
    docNumber: `${41 + k * 17}/${Y}`,
    docIssuer: CIVIL,
  }));
  const renunciation = {
    index: RENOUNCE_INDEX,
    date: within(start, end, 1 / 3),
    docNumber: `112/${Y}`,
    notes: "Stabilit în străinătate; renunță la dreptul din obște.",
  };
  const pastDates: Record<number, string[]> = {
    3: [iso(Y - 3, 7, 19), iso(Y - 3, 11, 3)],
    2: [iso(Y - 2, 6, 12), iso(Y - 2, 9, 3), iso(Y - 2, 12, 18)],
    1: [iso(Y - 1, 5, 21), iso(Y - 1, 8, 14), iso(Y - 1, 10, 2), iso(Y - 1, 12, 9), iso(Y - 1, 7, 8)],
  };
  const pastDeaths: EgalPlan["pastDeaths"] = Object.fromEntries(
    Object.entries(DEATHS_PAST).map(([back, idx]) => [Y - Number(back), idx.map((index, k) => ({ index, deathDate: pastDates[Number(back)][k] }))]),
  );
  const ev: SeedEvent[] = [];
  const push = (e: SeedEvent) => ev.push(e);
  const since = (frac: number) => within(A(L), today, frac);
  const death = (index: number, deathDate: string, registered: string, k: number) =>
    push({
      type: "removal",
      at: at(registered, "11:20"),
      by: "secretary",
      no: index + 1,
      reason: "death",
      date: deathDate,
      doc: { docType: DEATH_DOC, docNumber: `${23 + k * 19}/${deathDate.slice(0, 4)}`, docDate: deathDate, docIssuer: CIVIL },
    });
  const registered = (d: string) => [addDays(d, 7), today].sort()[0];

  /* — The table filed at the court in Y-3 is the starting point. — */
  push({ type: "journal", at: at(addDays(O, -2), "19:10"), by: "president", action: "create", entity: "organization" });
  for (const [i, who] of (["secretary", "accountant", "auditor"] as const).entries())
    push({ type: "journal", at: at(addDays(O, -2), `19:${20 + i * 4}`), by: "president", action: "invite", entity: "invitation", data: { role: who } });
  push({ type: "import", at: at(O, "10:15"), by: "secretary", date: importDoc.docDate, doc: importDoc, summary: `Import inițial: ${members.length} membri` });
  push({ type: "journal", at: at(addDays(O, 1), "09:00"), by: "president", action: "update", entity: "profile" });
  for (const [k, d] of pastDeaths[Y - 3].entries()) death(d.index, d.deathDate, registered(d.deathDate), k);

  /* — Every year: the assembly approves the table (entries at 18), firewood for everyone, money from the forest. — */
  const money: Record<number, number> = { [Y - 2]: 350, [Y - 1]: 420 };
  const admitted: Record<number, number[]> = {
    [Y - 2]: Array.from({ length: EGAL_ADMITTED_TWO_YEARS_AGO }, (_, i) => twoYearsAgo + i),
    [Y - 1]: Array.from({ length: EGAL_ADMITTED_LAST_YEAR }, (_, i) => EGAL_ADULTS + i),
  };
  const agenda = (y: number): Agenda[] => [
    { title: `Aprobarea raportului consiliului de conducere pe ${y - 1}`, majority: "simple" },
    { title: "Aprobarea tabelului actualizat al membrilor (intrați la 18 ani, ieșiți prin deces)", majority: "simple" },
    { title: `Aprobarea bugetului de venituri și cheltuieli ${y}`, majority: "simple" },
    { title: `Împărțirea lemnelor de foc ${y}: câte 2 m³ pentru fiecare membru de pe tabel`, majority: "simple" },
    ...(money[y]
      ? [{ title: `Împărțirea veniturilor din masa lemnoasă pe ${y - 1}: câte ${money[y]} lei de fiecare membru`, majority: "simple" as const }]
      : []),
  ];
  for (let y = Y - 2; y <= L; y++) {
    // After this year's assembly, keep every date between the assembly and today.
    const post = (days: number) => (y === Y ? within(A(y), today, days / 280) : addDays(A(y), days));
    push({
      type: "assembly",
      at: at(addDays(A(y), -35), "18:00"),
      by: "secretary",
      title: `Adunarea generală ordinară ${y}`,
      kind: "ordinary",
      call: "first",
      heldAt: A(y),
      location: "Căminul cultural Valea Zăbalei",
      agenda: agenda(y),
      held: {
        turnout: [0.55, 0.6, 0.58][y - (Y - 2)] ?? 0.58,
        pFor: [0.84, 0.9, 0.79, 0.88, 0.86],
        chair: TEAM.president.name,
        secretary: TEAM.secretary.name,
        closedAt: at(A(y), "13:20"),
      },
    });
    if (admitted[y])
      push({
        type: "admission",
        at: at(A(y), "15:00"),
        by: "secretary",
        nos: admitted[y].map((i) => i + 1),
        date: A(y),
        doc: { docType: "Hotărârea adunării generale", docNumber: `${y === Y - 1 ? 4 : 3}/${y}`, docDate: A(y) },
      });
    push({
      type: "distribution",
      at: at(post(12), "09:30"),
      by: "president",
      title: `Lemne de foc ${y}`,
      kind: "wood",
      perMember: 2,
      basis: "equal",
      decidedBy: `Hotărârea AG din ${roDate(A(y))}, punctul 4`,
      finalAt: at(post(12), "09:45"),
      deliver: { from: addDays(A(y), 20), to: addDays(A(y), 250), rate: y < L ? 0.995 : 0.95 },
    });
    if (money[y]) {
      push({
        type: "distribution",
        at: at(post(40), "11:00"),
        by: "president",
        title: `Venituri din pădure ${y - 1}`,
        kind: "money",
        perMember: money[y],
        basis: "equal",
        taxPct: dividendTax(y),
        decidedBy: `Hotărârea AG din ${roDate(A(y))}, punctul 5`,
        finalAt: at(post(40), "11:15"),
        deliver: { from: addDays(post(40), 5), to: addDays(post(40), 70), rate: y < L ? 0.99 : 0.96 },
      });
      push({
        type: "journal",
        at: at([addDays(post(40), 1), today].sort()[0], "14:30"),
        by: "accountant",
        action: "export",
        entity: "xlsx",
        data: { what: "dividende" },
      });
    }
    if (y < Y) {
      const back = Y - y;
      for (const [k, d] of pastDeaths[y].entries()) {
        if (d.index === h1) continue;
        death(d.index, d.deathDate, registered(d.deathDate), k);
      }
      if (back === 1) {
        // The death of one of two homonyms was first recorded on the other one, noticed by the birth date and undone.
        const d = pastDeaths[y].find((x) => x.index === h1)?.deathDate as string;
        death(h2, d, addDays(d, 7), 9);
        push({ type: "reverseLast", at: at(addDays(d, 10), "10:30"), by: "secretary", date: addDays(d, 10) });
        death(h1, d, addDays(d, 10), 9);
      }
      push({ type: "journal", at: at(iso(y, 12, 28), "16:00"), by: "president", action: "export", entity: "organization" });
    }
  }

  /* — This year: deaths, a renunciation, and the next assembly already being prepared. — */
  for (const d of deaths)
    push({
      type: "removal",
      at: at(registered(d.deathDate), "11:20"),
      by: "secretary",
      no: d.index + 1,
      reason: "death",
      date: d.deathDate,
      doc: { docType: DEATH_DOC, docNumber: d.docNumber, docDate: d.deathDate, docIssuer: d.docIssuer },
    });
  push({
    type: "removal",
    at: at(registered(renunciation.date), "12:40"),
    by: "secretary",
    no: renunciation.index + 1,
    reason: "renounce",
    date: renunciation.date,
    doc: { docType: "Cerere de renunțare", docNumber: renunciation.docNumber, docDate: renunciation.date, notes: renunciation.notes },
  });
  const nextAgenda: Agenda[] = [
    { title: `Aprobarea raportului consiliului de conducere pe ${L}`, majority: "simple" },
    { title: `Aprobarea tabelului actualizat al membrilor: intrările la 18 ani și ieșirile din ${L === Y ? Y : Y - 1}`, majority: "simple" },
    { title: `Aprobarea bugetului de venituri și cheltuieli ${L + 1}`, majority: "simple" },
    { title: `Alegerea consiliului de conducere pentru ${L + 1}–${L + 4}`, majority: "absolute" },
  ];
  push({
    type: "assembly",
    at: at(since(0.985), "18:00"),
    by: "secretary",
    title: `Adunarea generală ordinară ${L + 1}`,
    kind: "ordinary",
    call: "first",
    heldAt: A(L + 1),
    location: "Căminul cultural Valea Zăbalei",
    agenda: nextAgenda,
  });
  push({ type: "journal", at: at(since(0.97), "19:30"), by: "president", action: "invite", entity: "invitation", data: { role: "member" } });

  return {
    year: Y,
    lastAssemblyYear: L,
    onboarding: O,
    orgName: "Obștea de Moșneni Valea Zăbalei (demo)",
    legalName: "Obștea de Moșneni Valea Zăbalei (exemplu)",
    county: "Vrancea",
    locality: "Valea Zăbalei",
    registryInfo: "Persoană juridică prin sentința civilă nr. 312/2002 a Judecătoriei Focșani (exemplu)",
    forestOffice: "Ocolul Silvic Valea Zăbalei (exemplu)",
    shareUnit: "drepturi",
    members,
    importDoc,
    admission: {
      indexes: admitted[Y - 1],
      date: A(Y - 1),
      doc: { docType: "Hotărârea adunării generale", docNumber: `4/${Y - 1}`, docDate: A(Y - 1) },
    },
    deaths,
    pastDeaths,
    renunciation,
    homonyms: HOMONYM,
    location: "Căminul cultural Valea Zăbalei",
    closedAssembly: {
      title: `Adunarea generală ordinară ${L}`,
      heldAt: closedHeld,
      agenda: agenda(L),
      chair: TEAM.president.name,
      secretary: TEAM.secretary.name,
    },
    nextAssembly: { title: `Adunarea generală ordinară ${L + 1}`, heldAt: A(L + 1), agenda: nextAgenda },
    wood: { title: `Lemne de foc ${L}`, perMember: 2, decidedBy: `Hotărârea AG din ${roDate(A(L))}, punctul 4` },
    team: TEAM,
    events: ev,
  };
}
