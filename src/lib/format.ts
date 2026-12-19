import { INTL_LOCALE, type Locale } from "@/i18n/config";

const nf = (min: number, max: number, locale: Locale = "ro") =>
  new Intl.NumberFormat(INTL_LOCALE[locale], { minimumFractionDigits: min, maximumFractionDigits: max });

const toDate = (v: string | Date) => (typeof v === "string" ? new Date(v.length === 10 ? `${v}T12:00:00` : v) : v);

export function fmtDate(v: string | Date | null | undefined, locale: Locale = "ro") {
  if (!v) return "—";
  const d = toDate(v);
  if (Number.isNaN(d.getTime())) return String(v);
  return new Intl.DateTimeFormat(INTL_LOCALE[locale], { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Europe/Bucharest" }).format(d);
}

/** ro: 21 martie 2027 · hu: 2027. március 21. */
export function fmtDateLong(v: string | Date | null | undefined, locale: Locale = "ro") {
  if (!v) return "—";
  return new Intl.DateTimeFormat(INTL_LOCALE[locale], { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Bucharest" }).format(toDate(v));
}

export function fmtTime(v: Date, locale: Locale = "ro") {
  return new Intl.DateTimeFormat(INTL_LOCALE[locale], { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Bucharest" }).format(v);
}

export function fmtNum(v: number | string, digits = 2, locale: Locale = "ro") {
  return nf(0, digits, locale).format(Number(v));
}

export function fmtFixed(v: number | string, digits = 2, locale: Locale = "ro") {
  return nf(digits, digits, locale).format(Number(v));
}

/** Today's date (YYYY-MM-DD) in Romania, not in UTC: between midnight and 02:00/03:00 local time they differ. */
export function todayIso() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Bucharest", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}
