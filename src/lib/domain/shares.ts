/** Shares are stored as integer micro-units (value × SCALE) so sums never drift. */
export const SCALE = 1_000_000;

export function toUnits(value: number): number {
  return Math.round(value * SCALE);
}

export function fromUnits(units: number): number {
  return units / SCALE;
}

/** Parse "2,5" / "2.5" / "12" into units; returns null when invalid or negative. */
export function parseShare(input: string): number | null {
  const s = input.trim().replace(/\s/g, "").replace(",", ".");
  if (!/^\d+(\.\d+)?$/.test(s)) return null;
  const v = Number(s);
  if (!Number.isFinite(v) || v < 0) return null;
  return toUnits(v);
}

export type Fraction = { num: bigint; den: bigint };

function gcd(a: bigint, b: bigint): bigint {
  let x = a < 0n ? -a : a;
  let y = b < 0n ? -b : b;
  while (y) [x, y] = [y, x % y];
  return x || 1n;
}

function reduce(f: Fraction): Fraction {
  const g = gcd(f.num, f.den);
  return { num: f.num / g, den: f.den / g };
}

/** Parse a quota: "1/2", "50%", "0,25", "1". */
export function parseQuota(input: string): Fraction | null {
  const s = input.trim().replace(/\s/g, "").replace(",", ".");
  let m = /^(\d+)\/(\d+)$/.exec(s);
  if (m) {
    const den = BigInt(m[2]);
    if (den === 0n) return null;
    return reduce({ num: BigInt(m[1]), den });
  }
  m = /^(\d+(?:\.\d+)?)%$/.exec(s);
  const raw = m ? m[1] : /^\d+(?:\.\d+)?$/.test(s) ? s : null;
  if (raw === null) return null;
  const [int, dec = ""] = raw.split(".");
  let num = BigInt(int + dec);
  let den = 10n ** BigInt(dec.length);
  if (m) den *= 100n;
  if (num < 0n) return null;
  const r = reduce({ num, den });
  num = r.num;
  den = r.den;
  return { num, den };
}

export function sumFractions(fs: Fraction[]): Fraction {
  return fs.reduce<Fraction>((acc, f) => reduce({ num: acc.num * f.den + f.num * acc.den, den: acc.den * f.den }), {
    num: 0n,
    den: 1n,
  });
}

export function isWhole(f: Fraction) {
  return f.num === f.den;
}

export function formatFraction(f: Fraction) {
  return f.den === 1n ? `${f.num}` : `${f.num}/${f.den}`;
}

/**
 * Split `units` among quotas exactly (largest-remainder method).
 * Quotas must sum to 1. Returns integer units per quota and which index received remainder units.
 */
export function splitUnits(units: number, quotas: Fraction[]): { parts: number[]; remainderTo: number[] } {
  const total = BigInt(units);
  const exact = quotas.map((q) => ({ floor: (total * q.num) / q.den, rem: (total * q.num) % q.den, den: q.den }));
  const parts = exact.map((e) => e.floor);
  let left = total - parts.reduce((a, b) => a + b, 0n);
  // order by fractional remainder rem/den descending (compare cross-multiplied), stable by index
  const order = exact
    .map((e, i) => ({ i, e }))
    .sort((a, b) => {
      const l = a.e.rem * b.e.den;
      const r = b.e.rem * a.e.den;
      return l === r ? a.i - b.i : l > r ? -1 : 1;
    });
  const remainderTo: number[] = [];
  for (const { i } of order) {
    if (left <= 0n) break;
    parts[i] += 1n;
    left -= 1n;
    remainderTo.push(i);
  }
  return { parts: parts.map(Number), remainderTo };
}

export function percentOf(units: number, total: number): number {
  return total > 0 ? (units / total) * 100 : 0;
}

export function formatShare(units: number, decimals = 2, locale: "ro" | "hu" = "ro"): string {
  return new Intl.NumberFormat(locale === "hu" ? "hu-HU" : "ro-RO", {
    minimumFractionDigits: 0,
    maximumFractionDigits: decimals,
  }).format(fromUnits(units));
}

export function formatPct(pct: number, digits = 2, locale: "ro" | "hu" = "ro"): string {
  return `${new Intl.NumberFormat(locale === "hu" ? "hu-HU" : "ro-RO", { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(pct)}${locale === "hu" ? "%" : " %"}`;
}
