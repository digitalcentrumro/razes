import { describe, expect, it } from "vitest";
import { decision, quorum, tally, thresholdMet } from "@/lib/domain/assembly";

const people = (present: number, total: number) =>
  Array.from({ length: total }, (_, i) => ({ commonerId: `m${i}`, sharesUnits: 1, presence: i < present ? ("present" as const) : ("absent" as const) }));

describe("statute thresholds", () => {
  it("50 % + 1 means more than half, not 51 %", () => {
    expect(thresholdMet(151, 300, 51)).toBe(true); // 50.3 %
    expect(thresholdMet(150, 300, 51)).toBe(false); // exactly half
    expect(quorum(people(151, 300), "members", 51).met).toBe(true);
  });
  it("two thirds is exact", () => {
    expect(thresholdMet(200, 300, 67)).toBe(true); // 66.67 %
    expect(thresholdMet(199, 300, 67)).toBe(false);
  });
  it("one third and plain percentages", () => {
    expect(thresholdMet(100, 300, 33)).toBe(true);
    expect(thresholdMet(99, 300, 33)).toBe(false);
    expect(thresholdMet(60, 100, 60)).toBe(true);
    expect(thresholdMet(59, 100, 60)).toBe(false);
  });
  it("no quorum required still needs someone present", () => {
    expect(quorum(people(0, 10), "members", 0).met).toBe(false);
    expect(quorum(people(1, 10), "members", 0).met).toBe(true);
  });
});

describe("decision", () => {
  const roll = people(2, 10);
  const votes = [
    { commonerId: "m0", choice: "for" as const },
    { commonerId: "m1", choice: "for" as const },
  ];
  it("a vote without quorum is not a decision", () => {
    const t = tally(roll, votes, "equal", "simple");
    expect(t.passed).toBe(true);
    expect(decision(t, false)).toBe("no_quorum");
    expect(decision(t, true)).toBe("adopted");
  });
  it("nothing voted", () => {
    expect(decision(tally(roll, [], "equal", "simple"), false)).toBe("not_voted");
  });
});
