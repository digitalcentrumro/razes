export type Presence = "absent" | "present" | "proxy";
export type VotingMode = "equal" | "weighted";
export type QuorumBasis = "members" | "shares";
export type Majority = "simple" | "absolute" | "two_thirds";
export type Choice = "for" | "against" | "abstain";

export type RollRow = { commonerId: string; sharesUnits: number; presence: Presence };

/**
 * Whether `part` of `whole` reaches the statute threshold. The statute choices are words, not percentages:
 * 51 is "50 % + 1" (more than half: 151 of 300 is enough although it is 50.3 %), 67 is "two thirds" (200 of 300),
 * 33 is "one third". Any other value is a plain percentage. Integer arithmetic, so 2/3 is exact.
 */
export function thresholdMet(part: number, whole: number, pct: number): boolean {
  if (whole <= 0) return false;
  if (pct === 51) return part * 2 > whole;
  if (pct === 67) return part * 3 >= whole * 2;
  if (pct === 33) return part * 3 >= whole;
  return part * 100 >= whole * pct;
}

export function quorum(roll: RollRow[], basis: QuorumBasis, pct: number) {
  const eligible = roll.filter((r) => r.sharesUnits > 0);
  const present = eligible.filter((r) => r.presence !== "absent");
  const totalMembers = eligible.length;
  const presentMembers = present.length;
  const totalShares = eligible.reduce((a, r) => a + r.sharesUnits, 0);
  const presentShares = present.reduce((a, r) => a + r.sharesUnits, 0);
  const [part, whole] = basis === "members" ? [presentMembers, totalMembers] : [presentShares, totalShares];
  const ratio = whole ? part / whole : 0;
  return {
    totalMembers,
    presentMembers,
    totalShares,
    presentShares,
    ratioPct: ratio * 100,
    thresholdPct: pct,
    met: presentMembers > 0 && (pct <= 0 || thresholdMet(part, whole, pct)),
  };
}

/**
 * What the minutes record for one agenda item: no vote, adopted, rejected, or no decision because the assembly did not
 * have its statute quorum (a vote taken without quorum is not a valid decision of the commons).
 */
export type Decision = "not_voted" | "adopted" | "rejected" | "no_quorum";
export function decision(t: Tally, quorumMet: boolean): Decision {
  if (t.for + t.against + t.abstain === 0) return "not_voted";
  if (!quorumMet) return "no_quorum";
  return t.passed ? "adopted" : "rejected";
}

export type Tally = {
  for: number;
  against: number;
  abstain: number;
  notVoted: number;
  presentWeight: number;
  passed: boolean;
};

/**
 * Tally votes among present members.
 * simple: for > against · absolute: for > 50 % of present weight · two_thirds: for ≥ ⅔ of present weight.
 * Weight = 1 per member (equal) or shares (weighted).
 */
export function tally(roll: RollRow[], votes: { commonerId: string; choice: Choice }[], mode: VotingMode, majority: Majority): Tally {
  const present = roll.filter((r) => r.presence !== "absent" && r.sharesUnits > 0);
  const weight = (r: RollRow) => (mode === "equal" ? 1 : r.sharesUnits);
  const byId = new Map(votes.map((v) => [v.commonerId, v.choice]));
  const t = { for: 0, against: 0, abstain: 0, notVoted: 0 };
  let presentWeight = 0;
  for (const r of present) {
    const w = weight(r);
    presentWeight += w;
    const c = byId.get(r.commonerId);
    if (c === "for") t.for += w;
    else if (c === "against") t.against += w;
    else if (c === "abstain") t.abstain += w;
    else t.notVoted += w;
  }
  let passed = false;
  if (majority === "simple") passed = t.for > t.against;
  else if (majority === "absolute") passed = t.for * 2 > presentWeight;
  else passed = t.for * 3 >= presentWeight * 2 && presentWeight > 0;
  return { ...t, presentWeight, passed };
}

/** OG 26/2000: decisions can be challenged within 15 days. */
export function challengeDeadline(closedAt: Date): Date {
  const d = new Date(closedAt);
  d.setDate(d.getDate() + 15);
  return d;
}

/**
 * The outcome of every agenda item of an assembly, as the minutes record it (same rules as the printed minutes).
 * A statute quorum of 0 means "no quorum needed".
 */
export function itemOutcomes(a: {
  roll: RollRow[];
  items: { id: string; majority: string }[];
  votes: { agendaItemId: string; commonerId: string; choice: string }[];
  votingMode: string;
  quorumBasis: string;
  quorumPct: number;
}): Map<string, Decision> {
  const q = quorum(a.roll, a.quorumBasis as QuorumBasis, a.quorumPct);
  const quorumOk = q.met || a.quorumPct === 0;
  return new Map(
    a.items.map((i) => {
      const votes = a.votes.filter((v) => v.agendaItemId === i.id).map((v) => ({ commonerId: v.commonerId, choice: v.choice as Choice }));
      return [i.id, decision(tally(a.roll, votes, a.votingMode as VotingMode, i.majority as Majority), quorumOk)];
    }),
  );
}
