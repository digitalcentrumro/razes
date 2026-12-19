import { describe, expect, it } from "vitest";
import { itemOutcomes } from "@/lib/domain/assembly";
import { daysBetween, daysLeft, followStatusOf, isOverdue, mandateState, needsAttention, roleRank } from "@/lib/domain/governance";

const today = "2027-03-01";
const m = (startDate: string, endDate: string | null, endedOn: string | null = null) => ({ startDate, endDate, endedOn });

describe("mandate state", () => {
  it("counts whole calendar days", () => {
    expect(daysBetween("2027-03-01", "2027-03-31")).toBe(30);
    expect(daysBetween("2027-03-01", "2027-02-28")).toBe(-1);
    // Across the end of summer time: still whole days.
    expect(daysBetween("2026-10-20", "2026-11-03")).toBe(14);
  });
  it("is active, expiring within 60 days, expired after the last day", () => {
    expect(mandateState(m("2025-03-16", "2029-03-15"), today)).toBe("active");
    expect(mandateState(m("2023-03-16", "2027-04-30"), today)).toBe("expiring");
    expect(mandateState(m("2023-03-16", "2027-04-30"), "2027-03-01")).toBe("expiring");
    expect(mandateState(m("2023-03-16", "2027-05-01"), today)).toBe("active"); // 61 days left
    expect(mandateState(m("2023-03-16", "2027-03-01"), today)).toBe("expiring"); // last day still in office
    expect(daysLeft(m("2023-03-16", "2027-03-01"), today)).toBe(0);
    expect(mandateState(m("2023-03-16", "2027-02-28"), today)).toBe("expired");
  });
  it("without a term never expires; an early end wins; a later start is future", () => {
    expect(mandateState(m("2020-01-01", null), today)).toBe("active");
    expect(daysLeft(m("2020-01-01", null), today)).toBeNull();
    expect(mandateState(m("2025-03-16", "2029-03-15", "2026-06-01"), today)).toBe("ended");
    expect(mandateState(m("2025-03-16", "2029-03-15", "2027-06-01"), today)).toBe("active"); // resignation announced for later
    expect(mandateState(m("2027-04-01", "2031-03-31"), today)).toBe("future");
  });
  it("warns about terms ending soon or over, unless someone was elected after", () => {
    const president = { role: "president", ...m("2023-03-16", "2027-02-15") };
    const auditor = { role: "auditor", ...m("2023-03-16", "2027-04-10") };
    const council = { role: "council", ...m("2025-03-16", "2029-03-15") };
    expect(needsAttention([president, auditor, council], today)).toEqual([president, auditor]);
    const reelected = { role: "president", ...m("2027-02-20", "2031-02-19") };
    expect(needsAttention([president, auditor, council, reelected], today)).toEqual([auditor]);
  });
  it("orders the leadership: president first, others last", () => {
    expect(["auditor", "other", "president", "council"].sort((a, b) => roleRank(a) - roleRank(b))).toEqual(["president", "council", "auditor", "other"]);
  });
});

describe("decision follow-up", () => {
  it("treats an unknown or empty status as to do", () => {
    expect(followStatusOf(null)).toBe("todo");
    expect(followStatusOf("bogus")).toBe("todo");
    expect(followStatusOf("done")).toBe("done");
  });
  it("is overdue only past the deadline and not done", () => {
    expect(isOverdue({ status: "todo", due: "2027-02-28" }, today)).toBe(true);
    expect(isOverdue({ status: "in_progress", due: "2027-03-01" }, today)).toBe(false);
    expect(isOverdue({ status: "done", due: "2027-01-01" }, today)).toBe(false);
    expect(isOverdue({ status: "todo", due: null }, today)).toBe(false);
  });
  it("finds the adopted items with the minutes' rules", () => {
    const roll = [
      { commonerId: "a", sharesUnits: 4, presence: "present" as const },
      { commonerId: "b", sharesUnits: 3, presence: "present" as const },
      { commonerId: "c", sharesUnits: 3, presence: "absent" as const },
    ];
    const items = [
      { id: "1", majority: "simple" },
      { id: "2", majority: "simple" },
      { id: "3", majority: "two_thirds" },
      { id: "4", majority: "simple" },
    ];
    const votes = [
      { agendaItemId: "1", commonerId: "a", choice: "for" },
      { agendaItemId: "1", commonerId: "b", choice: "against" },
      { agendaItemId: "2", commonerId: "a", choice: "against" },
      { agendaItemId: "2", commonerId: "b", choice: "for" },
      { agendaItemId: "3", commonerId: "a", choice: "for" },
      { agendaItemId: "3", commonerId: "b", choice: "abstain" },
    ];
    const base = { roll, items, votes, votingMode: "weighted", quorumBasis: "shares", quorumPct: 51 };
    const out = itemOutcomes(base);
    expect(Object.fromEntries(out)).toEqual({ "1": "adopted", "2": "rejected", "3": "rejected", "4": "not_voted" });
    // Without the statute quorum nothing is adopted.
    expect(itemOutcomes({ ...base, quorumPct: 80 }).get("1")).toBe("no_quorum");
    // A statute quorum of 0: no quorum needed.
    expect(itemOutcomes({ ...base, quorumPct: 0 }).get("1")).toBe("adopted");
  });
});
