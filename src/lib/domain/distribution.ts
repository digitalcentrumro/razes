/** All amounts handled in hundredths (integer) to avoid float drift. */
export type Recipient = { commonerId: string; sharesUnits: number };

export type AllocationResult = {
  allocations: { commonerId: string; amount: number; tax: number; net: number }[];
  undistributed: number;
};

export function toHundredths(v: number) {
  return Math.round(v * 100);
}

/**
 * Proportional allocation with an optional cap per member (water-filling) and rounding to `step`
 * (in hundredths: 10 = 0.1, 1 = 0.01). Largest-remainder rounding so totals reconcile.
 */
export function allocate(opts: {
  total: number; // hundredths
  recipients: Recipient[];
  basis: "shares" | "equal";
  cap?: number | null; // hundredths
  step: number; // hundredths
  taxPct?: number;
}): AllocationResult {
  const { recipients, basis, step } = opts;
  const cap = opts.cap && opts.cap > 0 ? opts.cap : null;
  const weights = recipients.map((r) => (basis === "equal" ? 1 : r.sharesUnits));
  const n = recipients.length;
  const exact = new Array<number>(n).fill(0);
  const capped = new Array<boolean>(n).fill(false);
  let remaining = opts.total;
  // water-filling: iterate until no new caps are hit
  for (let guard = 0; guard < n + 1; guard++) {
    const activeW = weights.reduce((a, w, i) => (capped[i] ? a : a + w), 0);
    if (activeW <= 0 || remaining <= 0) break;
    let newlyCapped = false;
    for (let i = 0; i < n; i++) {
      if (capped[i]) continue;
      const share = (remaining * weights[i]) / activeW;
      if (cap !== null && share >= cap) {
        exact[i] = cap;
        capped[i] = true;
        newlyCapped = true;
      }
    }
    if (!newlyCapped) {
      for (let i = 0; i < n; i++) if (!capped[i]) exact[i] = (remaining * weights[i]) / activeW;
      remaining = 0;
      break;
    }
    remaining = opts.total - exact.reduce((a, v, i) => (capped[i] ? a + v : a), 0);
  }
  // round to step with largest remainder, never exceeding cap
  const stepsTotal = Math.floor(exact.reduce((a, b) => a + b, 0) / step + 1e-9);
  const floors = exact.map((v) => Math.floor(v / step + 1e-9));
  let left = stepsTotal - floors.reduce((a, b) => a + b, 0);
  const order = exact.map((v, i) => ({ i, frac: v / step - floors[i] })).sort((a, b) => b.frac - a.frac || a.i - b.i);
  for (const { i } of order) {
    if (left <= 0) break;
    if (cap !== null && (floors[i] + 1) * step > cap) continue;
    floors[i] += 1;
    left -= 1;
  }
  const taxPct = opts.taxPct ?? 0;
  const allocations = recipients.map((r, i) => {
    const amount = floors[i] * step;
    const tax = Math.round((amount * taxPct) / 100);
    return { commonerId: r.commonerId, amount, tax, net: amount - tax };
  });
  const given = allocations.reduce((a, x) => a + x.amount, 0);
  return { allocations, undistributed: opts.total - given };
}
