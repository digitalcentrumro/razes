import { describe, expect, it } from "vitest";
import { localizeSummary } from "@/i18n/summary";
import { isAdultOn, turns18In } from "@/lib/domain/egalitarian";
import { EGAL_ADMITTED_LAST_YEAR, EGAL_ADMITTED_TWO_YEARS_AGO, EGAL_ADULTS, EGAL_MINORS, egalitarianPlan } from "@/server/seed/egalitarian-sample";
import { importSummary, SAMPLE_MEMBERS, sampleText, sharesPlan } from "@/server/seed/sample-data";
import { agDate, at, dividendTax, lastAgYear, type SeedEvent } from "@/server/seed/timeline";

// Mirrors the summaries repo.ts writes for the seeded mutations.
const inheritanceSummary = (name: string, n: number) => `Moștenire după ${name} → ${n === 1 ? "1 moștenitor" : `${n} moștenitori`}`;
const transferSummary = (a: string, b: string) => `Transfer de la ${a} către ${b}`;
const marker = (key: string) => `«${key}»`;
const TODAYS = ["2026-12-15", "2027-02-10", "2027-03-22", "2028-07-01", "2029-03-19", "2027-01-01"];

/** Nothing happens after today, and no act is recorded before it was issued. */
function expectNoFuture(events: SeedEvent[], today: string) {
  const end = Date.parse(`${today}T23:59:59+02:00`);
  for (const e of events) {
    expect(Date.parse(e.at), `${e.type} at ${e.at}`).toBeLessThanOrEqual(end);
    const effective = "date" in e ? e.date : "deathDate" in e ? e.deathDate : null;
    if (effective) expect(effective <= e.at.slice(0, 10), `${e.type} ${effective} recorded ${e.at}`).toBe(true);
    if (e.type === "assembly" && e.held) expect(e.heldAt <= today).toBe(true);
    if (e.type === "assembly" && !e.held) expect(e.heldAt > today).toBe(true);
  }
}

describe("calendar", () => {
  it("assembly on the third Sunday of March; last one held", () => {
    expect(agDate(2026)).toBe("2026-03-15");
    expect(agDate(2027)).toBe("2027-03-21");
    expect(new Date(`${agDate(2028)}T12:00:00Z`).getUTCDay()).toBe(0);
    expect(lastAgYear("2027-03-20")).toBe(2026);
    expect(lastAgYear("2027-03-21")).toBe(2027);
    expect([2024, 2025, 2026].map(dividendTax)).toEqual([8, 10, 16]);
    // Romanian summer time: last Sunday of March to last Sunday of October
    expect([at("2026-03-28"), at("2026-03-29"), at("2026-10-24"), at("2026-10-25")].map((x) => x.slice(-6))).toEqual(["+02:00", "+03:00", "+03:00", "+02:00"]);
  });
});

describe("share-based sample (composesorat)", () => {
  for (const locale of ["ro", "hu"] as const) {
    it(`${locale}: 186 members from the 2001 annex, same in every run`, () => {
      const a = sharesPlan(locale, "2026-12-15");
      const b = sharesPlan(locale, "2028-07-01");
      expect(a.members).toHaveLength(SAMPLE_MEMBERS);
      expect(a.members.map((m) => [m.fullName, m.units])).toEqual(b.members.map((m) => [m.fullName, m.units]));
      expect(a.members.filter((m) => m.email).length).toBeGreaterThan(10);
      expect(a.members.some((m) => !m.address)).toBe(true);
      expect(a.text.orgName).toMatch(/\(demo\)$/);
    });
  }
  for (const today of TODAYS) {
    const plan = sharesPlan("ro", today);
    const L = lastAgYear(today);
    it(`${today}: at least two years of history, nothing in the future`, () => {
      expect(plan.year).toBe(L);
      expectNoFuture(plan.events, today);
      expect(plan.onboarding < `${Number(today.slice(0, 4)) - 2}${today.slice(4)}`).toBe(true);
      const assemblies = plan.events.filter((e) => e.type === "assembly");
      const held = assemblies.filter((e) => e.type === "assembly" && e.held);
      expect(held.map((e) => e.type === "assembly" && e.heldAt.slice(0, 4))).toEqual([String(L - 2), String(L - 1), String(L - 1), String(L)]);
      expect(held.some((e) => e.type === "assembly" && e.kind === "extraordinary" && e.call === "second")).toBe(true);
      expect(assemblies.filter((e) => e.type === "assembly" && !e.held)).toHaveLength(1);
      const dist = plan.events.filter((e) => e.type === "distribution");
      const paid = dist.filter((e) => e.type === "distribution" && e.kind === "money" && e.finalAt);
      expect(new Set(paid.map((e) => e.at.slice(0, 4))).size).toBeGreaterThanOrEqual(2);
      expect(dist.filter((e) => e.type === "distribution" && e.kind === "wood")).toHaveLength(3);
      expect(dist.filter((e) => e.type === "distribution" && !e.finalAt)).toHaveLength(1);
      // the register changes cover every kind the app records
      const kinds = new Set(plan.events.map((e) => e.type));
      for (const k of ["import", "inheritance", "transfer", "correction", "reverseLast", "status"]) expect(kinds.has(k as SeedEvent["type"])).toBe(true);
    });
  }
  for (const locale of ["ro", "hu"] as const) {
    it(`${locale}: every seeded summary is localizable`, () => {
      const tx = sampleText(locale);
      const sample = [importSummary(186), transferSummary(`${tx.last[0]} ${tx.first[0]}`, `${tx.last[1]} ${tx.first[1]}`)];
      for (const n of [1, 2, 3]) sample.push(inheritanceSummary(`${tx.last[2]} ${tx.first[2]}`, n));
      sample.push(`Corecție cotă ${tx.last[3]} ${tx.first[3]}`, `Anulare: ${transferSummary("A B", "C D")}`);
      for (const s of sample) expect(localizeSummary(s, marker)).toMatch(/^«.*»$/);
    });
  }
  it("hu: names and texts are Hungarian (no Romanian-only letters)", () => {
    const tx = sampleText("hu");
    const plan = sharesPlan("hu", "2026-12-15");
    const texts = [...tx.first, ...tx.last, ...tx.villages, ...tx.streets, tx.orgName, tx.legalName, tx.location, tx.shareUnit, tx.forestOffice, tx.donee];
    texts.push(...tx.heirs.two, ...tx.heirs.three, tx.heirs.one, ...tx.heirs.mixed, tx.heirs.last, tx.correctionNote, tx.successionNote);
    texts.push(...Object.values(tx.team).flatMap((p) => Object.values(p)));
    for (const e of plan.events) {
      if (e.type === "assembly") texts.push(e.title, ...e.agenda.map((a) => a.title));
      if (e.type === "distribution") texts.push(e.title, e.decidedBy);
      if (e.type === "status") texts.push(e.notes);
      if ("doc" in e) texts.push(...Object.values(e.doc));
    }
    for (const s of texts) expect(s, s).not.toMatch(/[șțăâîȘȚĂÂÎşţ]/);
    expect(tx.shareUnit).toBe("öl");
  });
});

describe("egalitarian sample (obște devălmașă)", () => {
  for (const today of TODAYS) {
    const plan = egalitarianPlan(today);
    const Y = Number(today.slice(0, 4));
    const L = lastAgYear(today);
    it(`${today}: owners' table, minors and this year's changes`, () => {
      expect(plan.members).toHaveLength(EGAL_ADULTS + EGAL_ADMITTED_LAST_YEAR + EGAL_MINORS + EGAL_ADMITTED_TWO_YEARS_AGO);
      const minors = plan.members.filter((m) => m.status === "minor");
      expect(minors).toHaveLength(EGAL_ADMITTED_LAST_YEAR + EGAL_MINORS + EGAL_ADMITTED_TWO_YEARS_AGO);
      // adults on the initial table really are adults; minors are not yet 18 when imported
      for (const m of plan.members.filter((x) => x.status === "active")) expect(isAdultOn(m.birthDate, plan.importDoc.docDate)).toBe(true);
      for (const m of minors) expect(isAdultOn(m.birthDate, plan.importDoc.docDate)).toBe(false);
      // every batch had turned 18 by the assembly that put it on the table
      for (const e of plan.events) if (e.type === "admission") for (const no of e.nos) expect(isAdultOn(plan.members[no - 1].birthDate, e.date)).toBe(true);
      expect(plan.admission.date.startsWith(String(Y - 1))).toBe(true);
      // at least five minors turn 18 this year (work for /app/tabel-anual)
      expect(
        plan.members.filter((m, i) => m.status === "minor" && !plan.admission.indexes.includes(i) && turns18In(m.birthDate, Y)).length,
      ).toBeGreaterThanOrEqual(5);
      // seven deaths and one renunciation, all this year, after the last assembly, never in the future
      expect(plan.deaths).toHaveLength(7);
      for (const d of [...plan.deaths.map((x) => x.deathDate), plan.renunciation.date]) {
        expect(d.startsWith(String(Y))).toBe(true);
        expect(d > plan.closedAssembly.heldAt).toBe(true);
        expect(d <= today).toBe(true);
      }
      expect(plan.closedAssembly.heldAt <= today).toBe(true);
      expect(plan.closedAssembly.agenda.some((a) => a.title.includes("tabelului actualizat"))).toBe(true);
      expect(plan.wood.title).toBe(`Lemne de foc ${L}`);
      expect(plan.orgName).toMatch(/\(demo\)$/);
    });
    it(`${today}: four years of table, nothing in the future`, () => {
      expectNoFuture(plan.events, today);
      // deaths in each earlier year, entries at 18 two years ago and last year
      for (const y of [Y - 3, Y - 2, Y - 1]) expect(plan.pastDeaths[y].length).toBeGreaterThanOrEqual(2);
      const admissions = plan.events.filter((e) => e.type === "admission");
      expect(admissions.map((e) => e.type === "admission" && e.date.slice(0, 4))).toEqual([String(Y - 2), String(Y - 1)]);
      const held = plan.events.filter((e) => e.type === "assembly" && e.held);
      expect(held).toHaveLength(L - (Y - 2) + 1);
      expect(plan.events.filter((e) => e.type === "distribution" && e.kind === "money" && e.finalAt)).toHaveLength(2);
      // the homonym mistake: same name, different people, the wrong exit undone
      const [a, b] = plan.homonyms;
      expect(plan.members[a].fullName).toBe(plan.members[b].fullName);
      expect(plan.members[a].birthDate).not.toBe(plan.members[b].birthDate);
      expect(plan.events.some((e) => e.type === "reverseLast")).toBe(true);
    });
  }
  it("every seeded summary is localizable", () => {
    const plan = egalitarianPlan("2026-12-15");
    const name = plan.members[0].fullName;
    const sample = [
      `Import inițial: ${plan.members.length} membri`,
      `Intrări pe tabel: ${EGAL_ADMITTED_LAST_YEAR} membri`,
      `Ieșire de pe tabel (deces): ${name}`,
      `Ieșire de pe tabel (renunțare): ${name}`,
      `Intrare pe tabel: ${name}`,
      `Anulare: Ieșire de pe tabel (deces): ${name}`,
    ];
    for (const s of sample) expect(localizeSummary(s, marker)).toMatch(/^«.*»$/);
  });
});
