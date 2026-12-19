/**
 * The commons' leadership (mandates) and the follow-up of adopted decisions. Pure functions: dates are ISO strings
 * ("2027-04-16"), "today" is passed in (Romanian calendar day, see todayIso).
 */

export const MANDATE_ROLES = ["president", "vice_president", "council", "auditor", "secretary", "other"] as const;
export type MandateRole = (typeof MANDATE_ROLES)[number];

/** How long before the end of a term the board is warned (on the dashboard, and once by e-mail). */
export const EXPIRY_WARN_DAYS = 60;

export type MandateState = "future" | "active" | "expiring" | "expired" | "ended";

export type MandateDates = { startDate: string; endDate: string | null; endedOn: string | null };

const DAY = 86_400_000;
/** Whole days from `from` to `to` (both ISO dates), negative when `to` is earlier. */
export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to.slice(0, 10)}T00:00:00Z`) - Date.parse(`${from.slice(0, 10)}T00:00:00Z`)) / DAY);
}

/**
 * Where a mandate stands on `today`:
 * ended (resigned, revoked: endedOn reached) · expired (term over, nobody re-elected yet) · expiring (term ends within
 * EXPIRY_WARN_DAYS) · future (starts later) · active. The term's last day still counts as active.
 */
export function mandateState(m: MandateDates, today: string): MandateState {
  if (m.endedOn && m.endedOn <= today) return "ended";
  if (m.startDate > today) return "future";
  if (m.endDate && m.endDate < today) return "expired";
  if (m.endDate && daysBetween(today, m.endDate) <= EXPIRY_WARN_DAYS) return "expiring";
  return "active";
}

/** Days left in the term (0 on its last day), or null without a fixed term. */
export function daysLeft(m: MandateDates, today: string): number | null {
  return m.endDate ? daysBetween(today, m.endDate) : null;
}

/** Still holding office on `today` (expiring counts; expired does not: the term is over even if nobody replaced them). */
export const isCurrent = (s: MandateState) => s === "active" || s === "expiring";

/** Mandates that need the board's attention: a term ending soon or already over (the ones replaced are left out). */
export function needsAttention<T extends MandateDates & { role: string; endDate: string | null }>(mandates: T[], today: string): T[] {
  const states = mandates.map((m) => ({ m, s: mandateState(m, today) }));
  return states
    .filter(({ m, s }) => {
      if (s === "expiring") return true;
      if (s !== "expired") return false;
      // An expired term is settled when someone holds the same role now, elected after it ended.
      return !states.some((o) => o.m !== m && o.m.role === m.role && isCurrent(o.s) && o.m.startDate >= (m.endDate ?? ""));
    })
    .map(({ m }) => m)
    .sort((a, b) => (a.endDate ?? "").localeCompare(b.endDate ?? ""));
}

/** Leadership order on screen and on paper: president first, then vice-president, council, auditors, others. */
export function roleRank(role: string): number {
  const i = (MANDATE_ROLES as readonly string[]).indexOf(role);
  return i < 0 ? MANDATE_ROLES.length : i;
}

export const FOLLOW_STATUSES = ["todo", "in_progress", "done"] as const;
export type FollowStatus = (typeof FOLLOW_STATUSES)[number];

/** A decision without a recorded status is still to do. */
export const followStatusOf = (s: string | null | undefined): FollowStatus =>
  (FOLLOW_STATUSES as readonly string[]).includes(s ?? "") ? (s as FollowStatus) : "todo";

/** Past its deadline and not done. */
export function isOverdue(d: { status: FollowStatus; due: string | null }, today: string): boolean {
  return d.status !== "done" && !!d.due && d.due < today;
}
