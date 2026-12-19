import { describe, expect, it } from "vitest";
import { challengeDeadline, quorum, tally } from "@/lib/domain/assembly";
import { allocate } from "@/lib/domain/distribution";
import { isWhole, parseQuota, parseShare, splitUnits, sumFractions, toUnits } from "@/lib/domain/shares";

describe("shares", () => {
  it("parses Romanian decimals", () => {
    expect(parseShare("2,5")).toBe(2_500_000);
    expect(parseShare("abc")).toBeNull();
    expect(parseShare("-1")).toBeNull();
  });
  it("parses quotas", () => {
    expect(parseQuota("1/2")).toEqual({ num: 1n, den: 2n });
    expect(parseQuota("25%")).toEqual({ num: 1n, den: 4n });
    expect(parseQuota("0,25")).toEqual({ num: 1n, den: 4n });
    expect(parseQuota("1/0")).toBeNull();
  });
  it("quotas must sum to one", () => {
    expect(isWhole(sumFractions([parseQuota("1/2")!, parseQuota("1/4")!, parseQuota("1/4")!]))).toBe(true);
    expect(isWhole(sumFractions([parseQuota("1/3")!, parseQuota("1/3")!]))).toBe(false);
  });
  it("splits exactly with no lost units", () => {
    const units = toUnits(10);
    const thirds = [parseQuota("1/3")!, parseQuota("1/3")!, parseQuota("1/3")!];
    const { parts } = splitUnits(units, thirds);
    expect(parts.reduce((a, b) => a + b, 0)).toBe(units);
    expect(Math.max(...parts) - Math.min(...parts)).toBeLessThanOrEqual(1);
  });
});

describe("assembly", () => {
  const roll = [
    { commonerId: "a", sharesUnits: 50, presence: "present" as const },
    { commonerId: "b", sharesUnits: 30, presence: "absent" as const },
    { commonerId: "c", sharesUnits: 20, presence: "proxy" as const },
  ];
  it("quorum by shares and members", () => {
    expect(quorum(roll, "shares", 51).met).toBe(true);
    expect(quorum(roll, "shares", 71).met).toBe(false);
    // 2 of 3 members is exactly two thirds: the "două treimi (67 %)" statute choice is met.
    expect(quorum(roll, "members", 67).met).toBe(true);
    expect(quorum(roll, "members", 75).met).toBe(false);
  });
  it("tallies weighted and equal", () => {
    const votes = [
      { commonerId: "a", choice: "against" as const },
      { commonerId: "c", choice: "for" as const },
    ];
    expect(tally(roll, votes, "weighted", "simple").passed).toBe(false);
    expect(tally(roll, votes, "equal", "simple").passed).toBe(false); // 1 vs 1 → tie fails
    expect(tally(roll, [{ commonerId: "c", choice: "for" }], "weighted", "two_thirds").passed).toBe(false);
    expect(
      tally(
        roll,
        [
          { commonerId: "a", choice: "for" },
          { commonerId: "c", choice: "for" },
        ],
        "weighted",
        "two_thirds",
      ).passed,
    ).toBe(true);
  });
  it("15-day challenge window", () => {
    expect(challengeDeadline(new Date("2026-03-01T10:00:00Z")).toISOString().slice(0, 10)).toBe("2026-03-16");
  });
});

describe("distribution", () => {
  it("allocates by shares with cap and reconciles", () => {
    const r = allocate({
      total: 10000, // 100.00
      recipients: [
        { commonerId: "a", sharesUnits: 80 },
        { commonerId: "b", sharesUnits: 10 },
        { commonerId: "c", sharesUnits: 10 },
      ],
      basis: "shares",
      cap: 5000,
      step: 10,
    });
    const a = r.allocations.find((x) => x.commonerId === "a")!;
    expect(a.amount).toBe(5000);
    expect(r.allocations.reduce((s, x) => s + x.amount, 0) + r.undistributed).toBe(10000);
    expect(r.undistributed).toBe(0);
  });
  it("reports undistributed when everyone hits the cap", () => {
    const r = allocate({
      total: 10000,
      recipients: [
        { commonerId: "a", sharesUnits: 1 },
        { commonerId: "b", sharesUnits: 1 },
      ],
      basis: "equal",
      cap: 2000,
      step: 10,
    });
    expect(r.undistributed).toBe(6000);
  });
  it("applies withholding tax", () => {
    const r = allocate({ total: 100000, recipients: [{ commonerId: "a", sharesUnits: 1 }], basis: "equal", step: 1, taxPct: 10 });
    expect(r.allocations[0]).toMatchObject({ amount: 100000, tax: 10000, net: 90000 });
  });
});

import { parsePasted } from "@/lib/paste";

describe("paste parser", () => {
  it("parses Excel tab rows with header and decimal commas", () => {
    const rows = parsePasted("Nr\tNume\tLocalitate\tCotă\n1\tPop Ion\tArini\t2,5\n2\tRus Maria\tArini\t0,75\n");
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ registryNo: 1, fullName: "Pop Ion", locality: "Arini", shares: "2,5" });
  });
  it("parses semicolon CSV without numbers column first", () => {
    const rows = parsePasted("Bota Vasile;Poiana;Str. Morii 4;3");
    expect(rows[0]).toMatchObject({ fullName: "Bota Vasile", locality: "Poiana", address: "Str. Morii 4", shares: "3" });
  });
  it("flags missing share", () => {
    expect(parsePasted("Bota Vasile\tPoiana")[0].error).toBe("Lipsește cota");
  });
});

import { adultFrom, ageOn, isAdultOn, parseBirthDate, turns18In } from "@/lib/domain/egalitarian";

describe("egalitarian register", () => {
  it("parses Romanian and ISO birth dates", () => {
    expect(parseBirthDate("14.03.2008")).toBe("2008-03-14");
    expect(parseBirthDate("2008-03-14")).toBe("2008-03-14");
    expect(parseBirthDate("4/3/2008")).toBe("2008-03-04");
    expect(parseBirthDate("31.02.2008")).toBeNull();
    expect(parseBirthDate("2,5")).toBeNull();
  });
  it("computes age and the year someone turns 18", () => {
    expect(ageOn("2008-12-16", "2026-12-15")).toBe(17);
    expect(ageOn("2008-12-15", "2026-12-15")).toBe(18);
    expect(isAdultOn("2008-12-16", "2026-12-15")).toBe(false);
    expect(isAdultOn(null, "2026-12-15")).toBe(true);
    expect(turns18In("2008-06-01", 2026)).toBe(true);
    expect(turns18In("2009-01-01", 2026)).toBe(false);
    expect(adultFrom("2008-02-29")).toBe("2026-03-01");
  });
});

describe("paste parser, egalitarian lists", () => {
  it("reads name, locality and birth date without a share column", () => {
    const rows = parsePasted("Nr\tNume\tLocalitate\tData nașterii\n1\tPopa Ion\tNăruja\t14.03.1962\n2\tStan Elena\tNăruja\t2008-06-01", { egalitarian: true });
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ registryNo: 1, fullName: "Popa Ion", locality: "Năruja", birthDate: "14.03.1962" });
    expect(rows[0].error).toBeUndefined();
    expect(rows[1].birthDate).toBe("2008-06-01");
  });
  it("still requires a share in share-based commons", () => {
    expect(parsePasted("Popa Ion\tNăruja", {})[0].error).toBe("Lipsește cota");
    expect(parsePasted("Popa Ion\tNăruja", { egalitarian: true })[0].error).toBeUndefined();
  });
});
