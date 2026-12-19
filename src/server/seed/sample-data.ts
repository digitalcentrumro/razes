import type { Locale } from "@/i18n/config";
import { toUnits } from "@/lib/domain/shares";
import { FIRST, FIRST_HU, LAST, LAST_HU, rng, STREETS, STREETS_HU, VILLAGES, VILLAGES_HU } from "./names";
import {
  type Agenda,
  addDays,
  agDate,
  at,
  type Doc,
  dividendTax,
  exampleEmail,
  huDate,
  iso,
  lastAgYear,
  roDate,
  type SeedEvent,
  type SeedMember,
  type Team,
  within,
} from "./timeline";

/**
 * The share-based example (a composesorat that has used Răzeș for about three years), in the visitor's language.
 * Built relative to `today`: L is the year of the last general assembly already held, and the history runs from the
 * 2001 annex to the assembly that comes next. Mutation summaries stay Romanian templates (see i18n/summary.ts).
 */
type Heir = { name?: string; existing?: number; q: string };

export type SampleText = {
  demoUserName: string;
  orgName: string;
  legalName: string;
  county: string;
  locality: string;
  registryInfo: string;
  forestOffice: string;
  shareUnit: string;
  first: string[];
  last: string[];
  villages: string[];
  address: (street: string, no: number) => string;
  streets: string[];
  importDoc: Required<Omit<Doc, "notes">>;
  inheritanceDoc: { docType: string; docIssuer: string };
  heirs: { two: [string, string]; three: [string, string, string]; one: string; mixed: [string, string, string]; last: string };
  donee: string;
  transferDoc: { docType: string; docIssuer: string };
  donationDoc: { docType: string; docIssuer: string };
  correctionDoc: { docType: string; docIssuer: string };
  correctionNote: string;
  successionNote: string;
  suspendedNote: (agIso: string) => string;
  location: string;
  team: Team;
  assemblyTitle: (y: number) => string;
  extraordinaryTitle: (y: number) => string;
  agenda: {
    report: (y: number) => string;
    budget: (y: number) => string;
    wood: (y: number, m3: number) => string;
    dividends: (y: number, lei: number) => string;
    auditors: (from: number, to: number) => string;
    suspension: string;
    statuteEmail: string;
    forestPlan: (from: number, to: number) => string;
    guardContract: string;
  };
  woodTitle: (y: number) => string;
  moneyTitle: (y: number) => string;
  proposalTitle: (y: number) => string;
  decidedBy: (agIso: string, point: number) => string;
  proposalFor: (y: number) => string;
};

const ro = (n: number) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
const hu = (n: number) => (n < 10_000 ? String(n) : String(n).replace(/\B(?=(\d{3})+(?!\d))/g, " "));

const RO: SampleText = {
  demoUserName: "Vizitator demo",
  orgName: "Composesoratul Valea Brazilor (demo)",
  legalName: "Composesoratul Valea Brazilor (exemplu)",
  county: "Mureș",
  locality: "Valea Brazilor",
  registryInfo: "Înscris în Registrul asociațiilor și fundațiilor, nr. 12/2001 (exemplu)",
  forestOffice: "Ocolul Silvic Valea Brazilor (exemplu)",
  shareUnit: "stânjeni",
  first: FIRST,
  last: LAST,
  villages: VILLAGES,
  streets: STREETS,
  address: (street, no) => `Str. ${street} nr. ${no}`,
  importDoc: { docType: "Anexa validată de comisia județeană", docNumber: "1187", docDate: "2001-06-12", docIssuer: "Comisia județeană de fond funciar" },
  inheritanceDoc: { docType: "Certificat de moștenitor", docIssuer: "BNP Rus & asociații" },
  heirs: {
    two: ["Bârsan Elena", "Bârsan Mihai"],
    three: ["Oltean Rodica", "Oltean Vasile", "Oltean Ionela"],
    one: "Crăciun Simion",
    mixed: ["Hossu Anișoara", "Hossu Liviu", "Hossu Teodor"],
    last: "Suciu Margareta",
  },
  donee: "Șandru Raluca",
  transferDoc: { docType: "Contract de vânzare-cumpărare drepturi (între membri)", docIssuer: "BNP Pop Ioan" },
  donationDoc: { docType: "Contract de donație", docIssuer: "BNP Pop Ioan" },
  correctionDoc: { docType: "Proces-verbal de verificare a anexei", docIssuer: "Consiliul de administrație" },
  correctionNote: "Cotă trecută greșit la introducerea anexei; verificată pe anexa originală.",
  successionNote: "Decedat. Moștenitorii nu au depus încă certificatul.",
  suspendedNote: (d) => `Drepturi suspendate prin hotărârea AG din ${roDate(d)} (neplata contribuției de pază).`,
  location: "Căminul cultural Valea Brazilor",
  team: {
    president: { name: "Moldovan Ioana", jobTitle: "Președinte" },
    secretary: { name: "Pop Gheorghe", jobTitle: "Secretar" },
    accountant: { name: "Rus Elena", jobTitle: "Contabil" },
    auditor: { name: "Bota Aurel", jobTitle: "Cenzor" },
    invitee: { email: "brad.nicolae", jobTitle: "Pădurar" },
  },
  assemblyTitle: (y) => `Adunarea generală ordinară ${y}`,
  extraordinaryTitle: (y) => `Adunarea generală extraordinară ${y} (convocarea a doua)`,
  agenda: {
    report: (y) => `Aprobarea raportului consiliului de administrație pe ${y}`,
    budget: (y) => `Aprobarea bugetului de venituri și cheltuieli ${y}`,
    wood: (y, m3) => `Împărțirea lemnelor de foc ${y}: ${ro(m3)} m³, pe cote, maximum 20 m³/membru`,
    dividends: (y, lei) => `Aprobarea dividendelor pe ${y}: ${ro(lei)} lei, pe cote`,
    auditors: (a, b) => `Alegerea comisiei de cenzori pentru ${a}–${b}`,
    suspension: "Suspendarea drepturilor membrilor care nu au plătit contribuția de pază",
    statuteEmail: "Modificarea statutului: convocarea și prin email",
    forestPlan: (a, b) => `Aprobarea amenajamentului silvic pentru ${a}–${b}`,
    guardContract: "Mandatarea consiliului de administrație să semneze contractul de pază cu ocolul silvic",
  },
  woodTitle: (y) => `Lemne de foc ${y}`,
  moneyTitle: (y) => `Dividende ${y}`,
  proposalTitle: (y) => `Dividende ${y} (propunere)`,
  decidedBy: (d, p) => `Hotărârea AG din ${roDate(d)}, punctul ${p}`,
  proposalFor: (y) => `Propunere pentru AG ${y}`,
};

const HU: SampleText = {
  demoUserName: "Demó látogató",
  orgName: "Fenyőpataki Közbirtokosság (demo)",
  legalName: "Fenyőpataki Közbirtokosság (példa)",
  county: "Hargita",
  locality: "Fenyőpatak",
  registryInfo: "Bejegyezve az egyesületek és alapítványok nyilvántartásába, 12/2001. szám alatt (példa)",
  forestOffice: "Fenyőpataki Erdészet (példa)",
  shareUnit: "öl",
  first: FIRST_HU,
  last: LAST_HU,
  villages: VILLAGES_HU,
  streets: STREETS_HU,
  address: (street, no) => `${street} utca ${no}.`,
  importDoc: {
    docType: "A megyei bizottság által jóváhagyott melléklet",
    docNumber: "1187",
    docDate: "2001-06-12",
    docIssuer: "Hargita Megyei Földalap Bizottság",
  },
  inheritanceDoc: { docType: "Öröklési bizonyítvány", docIssuer: "Dr. Péter Enikő közjegyző, Csíkszereda" },
  heirs: {
    two: ["Balázs Erzsébet", "Balázs Mihály"],
    three: ["Lukács Rozália", "Lukács Béla", "Lukács Ilona"],
    one: "Demeter Simon",
    mixed: ["Kedves Anikó", "Kedves László", "Kedves Tivadar"],
    last: "Simó Margit",
  },
  donee: "Sándor Rebeka",
  transferDoc: { docType: "Adásvételi szerződés arányjogokra (tagok között)", docIssuer: "Dr. Bodó Attila közjegyző, Székelyudvarhely" },
  donationDoc: { docType: "Ajándékozási szerződés", docIssuer: "Dr. Bodó Attila közjegyző, Székelyudvarhely" },
  correctionDoc: { docType: "A melléklet ellenőrzési jegyzőkönyve", docIssuer: "Igazgatótanács" },
  correctionNote: "A melléklet bevitelekor hibásan rögzített arányrész; az eredeti melléklet alapján ellenőrizve.",
  successionNote: "Elhunyt. Az örökösök még nem nyújtották be az öröklési bizonyítványt.",
  suspendedNote: (d) => `Jogai a ${huDate(d)} közgyűlési határozattal felfüggesztve (az erdőőrzési hozzájárulás meg nem fizetése miatt).`,
  location: "Fenyőpataki kultúrotthon",
  team: {
    president: { name: "Kovács Ilona", jobTitle: "Elnök" },
    secretary: { name: "Szabó György", jobTitle: "Titkár" },
    accountant: { name: "Fazakas Éva", jobTitle: "Könyvelő" },
    auditor: { name: "Bíró Aurél", jobTitle: "Számvizsgáló" },
    invitee: { email: "fenyo.miklos", jobTitle: "Erdész" },
  },
  assemblyTitle: (y) => `Rendes közgyűlés ${y}`,
  extraordinaryTitle: (y) => `Rendkívüli közgyűlés ${y} (második összehívás)`,
  agenda: {
    report: (y) => `Az igazgatótanács ${y}. évi beszámolójának jóváhagyása`,
    budget: (y) => `A ${y}. évi bevételi és kiadási költségvetés jóváhagyása`,
    wood: (y, m3) => `A ${y}. évi tűzifa kiosztása: ${hu(m3)} m³, arányrészek szerint, tagonként legfeljebb 20 m³`,
    dividends: (y, lei) => `A ${y}. évi osztalék jóváhagyása: ${hu(lei)} lej, arányrészek szerint`,
    auditors: (a, b) => `A számvizsgáló bizottság megválasztása (${a}–${b})`,
    suspension: "Az erdőőrzési hozzájárulást nem fizető tagok jogainak felfüggesztése",
    statuteEmail: "Az alapszabály módosítása: a közgyűlési meghívó e-mailben is kiküldhető",
    forestPlan: (a, b) => `Az erdőgazdálkodási terv jóváhagyása (${a}–${b})`,
    guardContract: "Az igazgatótanács felhatalmazása az erdőőrzési szerződés aláírására az erdészettel",
  },
  woodTitle: (y) => `Tűzifa ${y}`,
  moneyTitle: (y) => `Osztalék ${y}`,
  proposalTitle: (y) => `Osztalék ${y} (javaslat)`,
  decidedBy: (d, p) => `A ${huDate(d)} közgyűlés határozata, ${p}. napirendi pont`,
  proposalFor: (y) => `Javaslat a következő közgyűlésre (${y})`,
};

export function sampleText(locale: Locale): SampleText {
  return locale === "hu" ? HU : RO;
}

export const SAMPLE_MEMBERS = 186;
export const importSummary = (n: number) => `Import inițial din anexa validată: ${n} membri`;

/** The 186 members of the 2001 annex (same names and shares in every run), with contact data as a real list has it. */
export function sampleMembers(tx: SampleText): SeedMember[] {
  const r = rng(20260315);
  const pick = <T>(a: T[]) => a[Math.floor(r() * a.length)];
  const rows: SeedMember[] = Array.from({ length: SAMPLE_MEMBERS }, () => {
    const big = r() < 0.06;
    const v = big ? 10 + Math.round(r() * 60) / 4 : 0.5 + Math.round(r() * 22) / 4;
    const village = pick(tx.villages);
    return {
      fullName: `${pick(tx.last)} ${pick(tx.first)}`,
      locality: village,
      address: tx.address(pick(tx.streets), 1 + Math.floor(r() * 240)),
      phone: r() < 0.55 ? `07${Math.floor(20000000 + r() * 79999999)}` : null,
      units: toUnits(v),
    };
  });
  // A real list is uneven: a few e-mails (mostly the younger ones, who also have a phone), a few missing addresses.
  const c = rng(20261216);
  for (const [i, m] of rows.entries()) {
    const x = c();
    if (x < (m.phone ? 0.24 : 0.04)) m.email = exampleEmail(m.fullName, i + 1);
    const y = c();
    if (y < 0.035) m.address = null;
    else if (y < 0.045) m.locality = null;
  }
  return rows;
}

export type SharesPlan = {
  text: SampleText;
  /** Year of the last general assembly already held. */
  year: number;
  /** The day the commons started using Răzeș (the older history was entered that day, from the original acts). */
  onboarding: string;
  members: SeedMember[];
  events: SeedEvent[];
  money: Record<number, number>;
  wood: Record<number, number>;
};

/** Every event of the example composesorat, from the 2001 annex to the assembly that comes next. */
export function sharesPlan(locale: Locale, today: string): SharesPlan {
  const tx = sampleText(locale);
  const L = lastAgYear(today);
  const O = iso(L - 3, 11, 8);
  const A = (y: number) => agDate(y);
  const T = tx.team;
  const ev: SeedEvent[] = [];
  const push = (e: SeedEvent) => ev.push(e);
  const cert = (n: number, y: number) => ({ ...tx.inheritanceDoc, docNumber: `${n}/${y}` });
  // Dividends for year y are approved at the assembly of y + 1; firewood is decided at that year's assembly.
  const money: Record<number, number> = { [L - 3]: 142_000, [L - 2]: 168_500, [L - 1]: 176_000, [L]: 184_000 };
  const wood: Record<number, number> = { [L - 2]: 1_100, [L - 1]: 1_180, [L]: 1_250 };
  // After the last assembly everything happens between that day and today, so the demo never shows the future.
  const since = (frac: number) => within(A(L), today, frac);

  /* — The day the commons started with Răzeș: the 2001 annex and the changes recorded on paper since. — */
  push({ type: "journal", at: at(addDays(O, -2), "18:40"), by: "president", action: "create", entity: "organization" });
  for (const [i, who] of (["secretary", "accountant", "auditor"] as const).entries())
    push({ type: "journal", at: at(addDays(O, -2), `18:${50 + i * 3}`), by: "president", action: "invite", entity: "invitation", data: { role: who } });
  push({ type: "import", at: at(O, "10:15"), by: "secretary", date: tx.importDoc.docDate, doc: tx.importDoc, summary: importSummary(SAMPLE_MEMBERS) });
  const old: [number, string, string, Heir[]][] = [
    [
      7,
      iso(L - 7, 11, 4),
      `142/${L - 7}`,
      [
        { name: tx.heirs.two[0], q: "1/2" },
        { name: tx.heirs.two[1], q: "1/2" },
      ],
    ],
    [23, iso(L - 5, 2, 17), `38/${L - 5}`, [{ existing: 24, q: "1/1" }]],
    [41, iso(L - 4, 9, 30), `511/${L - 4}`, tx.heirs.three.map((name) => ({ name, q: "1/3" }))],
  ];
  for (const [k, [no, date, nr, heirs]] of old.entries())
    push({
      type: "inheritance",
      at: at(O, `1${k < 2 ? "0" : "1"}:${k < 2 ? 40 + k * 12 : 10}`),
      by: "secretary",
      no,
      deathDate: date,
      doc: { ...tx.inheritanceDoc, docNumber: nr, docDate: date },
      heirs: heirs.map((h) => ({ no: h.existing, name: h.name, q: h.q })),
    });
  push({
    type: "transfer",
    at: at(O, "11:30"),
    by: "secretary",
    from: 77,
    to: 78,
    part: 0.5,
    date: iso(L - 3, 7, 14),
    doc: { ...tx.transferDoc, docNumber: "2310", docDate: iso(L - 3, 7, 14) },
  });
  push({ type: "journal", at: at(addDays(O, 1), "09:05"), by: "president", action: "update", entity: "profile" });

  /* — The yearly cycle: assembly, firewood, dividends of the year before, the register kept up to date. — */
  const ordinary = (y: number, extra: Agenda, turnout: number, pFor: number[]) => {
    push({
      type: "assembly",
      at: at(addDays(A(y), -35), "17:30"),
      by: "secretary",
      title: tx.assemblyTitle(y),
      kind: "ordinary",
      call: "first",
      heldAt: A(y),
      location: tx.location,
      agenda: [
        { title: tx.agenda.report(y - 1), majority: "simple" },
        { title: tx.agenda.budget(y), majority: "simple" },
        { title: tx.agenda.wood(y, wood[y]), majority: "simple" },
        { title: tx.agenda.dividends(y - 1, money[y - 1]), majority: "simple" },
        extra,
      ],
      held: { turnout, pFor, chair: T.president.name, secretary: T.secretary.name, closedAt: at(A(y), "13:40") },
    });
  };
  const yearlyDistributions = (y: number, woodAt: string, moneyAt: string, deliverTo: string) => {
    push({
      type: "distribution",
      at: at(woodAt, "09:30"),
      by: "president",
      title: tx.woodTitle(y),
      kind: "wood",
      total: wood[y],
      basis: "shares",
      cap: 20,
      decidedBy: tx.decidedBy(A(y), 3),
      finalAt: at(woodAt, "09:45"),
      // Older years are long settled: almost everyone took their wood and money; this year is still under way.
      deliver: { from: addDays(A(y), 175), to: deliverTo, rate: y < L ? 0.995 : 0.95 },
    });
    push({
      type: "distribution",
      at: at(moneyAt, "11:00"),
      by: "president",
      title: tx.moneyTitle(y - 1),
      kind: "money",
      total: money[y - 1],
      basis: "shares",
      taxPct: dividendTax(y),
      decidedBy: tx.decidedBy(A(y), 4),
      finalAt: at(moneyAt, "11:20"),
      deliver: { from: addDays(moneyAt, 6), to: addDays(moneyAt, 80), rate: y < L ? 0.985 : 0.93 },
    });
    push({
      type: "journal",
      at: at([addDays(moneyAt, 2), today].sort()[0], "15:10"),
      by: "accountant",
      action: "export",
      entity: "xlsx",
      data: { what: "dividende" },
    });
  };

  // Year L-2
  push({
    type: "correction",
    at: at(iso(L - 2, 1, 22), "12:10"),
    by: "secretary",
    no: 105,
    addUnits: toUnits(0.5),
    date: iso(L - 2, 1, 20),
    doc: { ...tx.correctionDoc, docNumber: `2/${L - 2}`, docDate: iso(L - 2, 1, 20), notes: tx.correctionNote },
  });
  ordinary(L - 2, { title: tx.agenda.auditors(L - 2, L), majority: "simple" }, 0.58, [0.88, 0.8, 0.84, 0.79, 0.9]);
  push({
    type: "inheritance",
    at: at(iso(L - 2, 5, 19)),
    by: "secretary",
    no: 58,
    deathDate: iso(L - 2, 5, 8),
    doc: { ...cert(207, L - 2), docDate: iso(L - 2, 5, 8) },
    heirs: [
      { name: tx.heirs.one, q: "3/4" },
      { no: 59, q: "1/4" },
    ],
  });
  yearlyDistributions(L - 2, addDays(A(L - 2), 9), addDays(A(L - 2), 45), addDays(A(L - 2), 260));
  push({ type: "journal", at: at(iso(L - 2, 12, 28), "16:20"), by: "president", action: "export", entity: "organization" });

  // Year L-1
  ordinary(L - 1, { title: tx.agenda.suspension, majority: "absolute" }, 0.61, [0.86, 0.83, 0.85, 0.8, 0.66]);
  for (const no of [30, 112])
    push({ type: "status", at: at(addDays(A(L - 1), 3), "10:30"), by: "secretary", no, status: "suspended", notes: tx.suspendedNote(A(L - 1)) });
  // A sale recorded on the wrong buyer (the next name on the list), undone the same day and recorded again.
  const sale = { ...tx.transferDoc, docNumber: "1046", docDate: iso(L - 1, 5, 6) };
  push({ type: "transfer", at: at(iso(L - 1, 5, 12), "10:20"), by: "secretary", from: 120, to: 121, part: 0.5, date: iso(L - 1, 5, 6), doc: sale });
  push({ type: "reverseLast", at: at(iso(L - 1, 5, 12), "15:05"), by: "secretary", date: iso(L - 1, 5, 12) });
  push({ type: "transfer", at: at(iso(L - 1, 5, 12), "15:12"), by: "secretary", from: 120, to: 122, part: 0.5, date: iso(L - 1, 5, 6), doc: sale });
  yearlyDistributions(L - 1, addDays(A(L - 1), 10), addDays(A(L - 1), 44), addDays(A(L - 1), 262));
  // The first call of the extraordinary assembly had no quorum; the second call, a week later, decides on any turnout.
  const extra = addDays(A(L - 1), 154);
  push({
    type: "assembly",
    at: at(addDays(extra, -7), "20:10"),
    by: "secretary",
    title: tx.extraordinaryTitle(L - 1),
    kind: "extraordinary",
    call: "second",
    heldAt: extra,
    location: tx.location,
    agenda: [
      { title: tx.agenda.forestPlan(L - 1, L + 8), majority: "simple" },
      { title: tx.agenda.guardContract, majority: "simple" },
    ],
    held: { turnout: 0.34, pFor: [0.83, 0.77], chair: T.president.name, secretary: T.secretary.name, closedAt: at(extra, "12:05") },
  });
  push({
    type: "status",
    at: at(iso(L - 1, 9, 25)),
    by: "secretary",
    no: 12,
    status: "succession",
    deathDate: iso(L - 1, 9, 14),
    notes: tx.successionNote,
  });
  push({
    type: "inheritance",
    at: at(iso(L - 1, 10, 30)),
    by: "secretary",
    no: 96,
    deathDate: iso(L - 1, 10, 21),
    doc: { ...cert(655, L - 1), docDate: iso(L - 1, 10, 21) },
    heirs: [
      { name: tx.heirs.mixed[0], q: "1/2" },
      { name: tx.heirs.mixed[1], q: "1/4" },
      { name: tx.heirs.mixed[2], q: "1/4" },
    ],
  });
  push({
    type: "transfer",
    at: at(iso(L - 1, 11, 25), "11:40"),
    by: "secretary",
    from: 88,
    toName: tx.donee,
    part: 0.5,
    date: iso(L - 1, 11, 18),
    doc: { ...tx.donationDoc, docNumber: "3388", docDate: iso(L - 1, 11, 18) },
  });
  push({
    type: "status",
    at: at(iso(L - 1, 12, 10)),
    by: "secretary",
    no: 64,
    status: "succession",
    deathDate: iso(L - 1, 12, 2),
    notes: tx.successionNote,
  });
  push({ type: "journal", at: at(iso(L - 1, 12, 29), "16:05"), by: "president", action: "export", entity: "organization" });

  // Year L, up to today
  push({
    type: "status",
    at: at(iso(L, 1, 20)),
    by: "secretary",
    no: 150,
    status: "succession",
    deathDate: iso(L, 1, 11),
    notes: tx.successionNote,
  });
  push({
    type: "status",
    at: at(iso(L, 3, 4)),
    by: "secretary",
    no: 171,
    status: "succession",
    deathDate: iso(L, 2, 26),
    notes: tx.successionNote,
  });
  ordinary(L, { title: tx.agenda.statuteEmail, majority: "two_thirds" }, 0.64, [0.86, 0.78, 0.81, 0.84, 0.61]);
  yearlyDistributions(L, since(0.04), since(0.15), addDays(A(L), 262));
  push({
    type: "inheritance",
    at: at(since(0.27)),
    by: "secretary",
    no: 133,
    deathDate: since(0.2),
    doc: { ...cert(119, L), docDate: since(0.2) },
    heirs: [{ name: tx.heirs.last, q: "1/1" }],
  });
  push({ type: "journal", at: at(since(0.6), "12:30"), by: "secretary", action: "update", entity: "commoner" });
  push({
    type: "transfer",
    at: at(since(0.82), "10:50"),
    by: "secretary",
    from: 140,
    to: 141,
    part: 0.25,
    date: since(0.78),
    doc: { ...tx.transferDoc, docNumber: "2977", docDate: since(0.78) },
  });
  push({
    type: "assembly",
    at: at(since(0.985), "18:00"),
    by: "secretary",
    title: tx.assemblyTitle(L + 1),
    kind: "ordinary",
    call: "first",
    heldAt: A(L + 1),
    location: tx.location,
    agenda: [
      { title: tx.agenda.report(L), majority: "simple" },
      { title: tx.agenda.budget(L + 1), majority: "simple" },
      { title: tx.agenda.dividends(L, money[L]), majority: "simple" },
      { title: tx.agenda.auditors(L + 1, L + 3), majority: "simple" },
    ],
  });
  push({
    type: "distribution",
    at: at(since(0.93), "12:00"),
    by: "president",
    title: tx.proposalTitle(L),
    kind: "money",
    total: money[L],
    basis: "shares",
    taxPct: dividendTax(L + 1),
    decidedBy: tx.proposalFor(L + 1),
  });
  push({ type: "journal", at: at(since(0.97), "19:10"), by: "president", action: "invite", entity: "invitation", data: { role: "member" } });
  return { text: tx, year: L, onboarding: O, members: sampleMembers(tx), events: ev, money, wood };
}
