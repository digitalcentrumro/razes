import { describe, expect, it } from "vitest";
import { attendance, byLocality, dividendsByYear, dividendsPerMember, missingData, type ReportMember, successionsToRecord } from "@/lib/reports";

const m = (registryNo: number, o: Partial<ReportMember> = {}): ReportMember => ({
  id: `m${registryNo}`,
  registryNo,
  fullName: `Membru ${registryNo}`,
  locality: "Bădeni",
  address: "Nr. 1",
  phone: "0740",
  email: null,
  status: "active",
  units: 1_000_000,
  deathDate: null,
  ...o,
});

describe("reports", () => {
  it("groups members by village, case-insensitive, with the share of the total; no village last", () => {
    const rows = byLocality([m(1), m(2, { locality: "bădeni " }), m(3, { locality: "Valea Mare", units: 2_000_000 }), m(4, { locality: null, units: 0 })]);
    expect(rows.map((r) => [r.locality, r.members, r.holders])).toEqual([
      ["Bădeni", 2, 2],
      ["Valea Mare", 1, 1],
      [null, 1, 0],
    ]);
    expect(rows[0].pct).toBe(50);
  });
  it("lists deceased and succession members who still hold shares", () => {
    const rows = successionsToRecord([m(3, { status: "deceased" }), m(1, { status: "succession" }), m(2, { status: "deceased", units: 0 }), m(4)]);
    expect(rows.map((r) => r.registryNo)).toEqual([1, 3]);
  });
  it("counts missing contact data", () => {
    const r = missingData([m(1, { phone: "" }), m(2, { address: null, phone: null }), m(3)]);
    expect([r.rows.length, r.locality, r.address, r.phone]).toEqual([2, 0, 1, 2]);
    expect(r.rows[1].missing).toEqual(["address", "phone"]);
  });
  it("finds members who never came to the last closed assemblies", () => {
    const members = [m(1), m(2), m(3), m(4, { units: 0 })];
    const closed = [
      { id: "a", title: "AG 2025", heldAt: "2025-03-01" },
      { id: "b", title: "AG 2026", heldAt: "2026-03-01" },
    ];
    const roll = [
      { assemblyId: "a", commonerId: "m1", presence: "present" },
      { assemblyId: "a", commonerId: "m2", presence: "absent" },
      { assemblyId: "b", commonerId: "m2", presence: "absent" },
      { assemblyId: "b", commonerId: "m1", presence: "proxy" },
      { assemblyId: "b", commonerId: "m4", presence: "absent" },
    ];
    const r = attendance(members, closed, roll);
    expect(r.assemblies.map((a) => [a.id, a.present, a.total])).toEqual([
      ["b", 1, 3],
      ["a", 1, 2],
    ]);
    // m3 was never on a list, m4 has no shares any more: only m2
    expect(r.neverCame.map((x) => x.registryNo)).toEqual([2]);
  });
  it("sums dividends per year and per member", () => {
    const allocs = [
      { year: 2026, distributionId: "d1", commonerId: "m1", amount: 100, tax: 10, net: 90 },
      { year: 2026, distributionId: "d2", commonerId: "m1", amount: 50.005, tax: 5, net: 45.005 },
      { year: 2025, distributionId: "d0", commonerId: "m2", amount: 20, tax: 2, net: 18 },
    ];
    expect(dividendsByYear(allocs)).toEqual([
      { year: 2026, distributions: 2, recipients: 1, gross: 150.01, tax: 15, net: 135.01 },
      { year: 2025, distributions: 1, recipients: 1, gross: 20, tax: 2, net: 18 },
    ]);
    expect(dividendsPerMember(allocs, 2025)).toEqual([{ commonerId: "m2", gross: 20, tax: 2, net: 18 }]);
  });
});
