import { SCALE } from "./shares";

/**
 * Egalitarian commons (obști devălmașe, e.g. in Vrancea): every member on the owners' table holds one
 * equal right, acquired by birth at 18 and lost at death. Internally a right is exactly one share unit,
 * so quorum, votes and distributions reuse the same engine as share-based commons.
 */
export const EGAL_UNIT = SCALE;
export const ADULT_AGE = 18;

/** Accepts 2008-03-14, 14.03.2008, 14/03/2008 or 14-03-2008; returns ISO yyyy-mm-dd or null. */
export function parseBirthDate(input: string | null | undefined): string | null {
  const s = (input ?? "").trim();
  if (!s) return null;
  let y: number;
  let m: number;
  let d: number;
  let r = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s);
  if (r) [y, m, d] = [Number(r[1]), Number(r[2]), Number(r[3])];
  else {
    r = /^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/.exec(s);
    if (!r) return null;
    [d, m, y] = [Number(r[1]), Number(r[2]), Number(r[3])];
  }
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d || y < 1890) return null;
  return dt.toISOString().slice(0, 10);
}

/** Completed years on a given ISO date. */
export function ageOn(birthDate: string, onIso: string): number {
  const [by, bm, bd] = birthDate.split("-").map(Number);
  const [y, m, d] = onIso.split("-").map(Number);
  return y - by - (m < bm || (m === bm && d < bd) ? 1 : 0);
}

export function isAdultOn(birthDate: string | null | undefined, onIso: string): boolean {
  return !birthDate || ageOn(birthDate, onIso) >= ADULT_AGE;
}

/** The date someone turns 18. */
export function adultFrom(birthDate: string): string {
  const [y, m, d] = birthDate.split("-").map(Number);
  // 29 Feb → 1 Mar in non-leap years
  return new Date(Date.UTC(y + ADULT_AGE, m - 1, d)).toISOString().slice(0, 10);
}

/** True when the person turns 18 during the given calendar year. */
export function turns18In(birthDate: string | null | undefined, year: number): boolean {
  return !!birthDate && Number(birthDate.slice(0, 4)) + ADULT_AGE === year;
}
