import type { Locale } from "./config";
import { hu } from "./hu";

export type Vars = Record<string, string | number | null | undefined>;
export type T = (key: string, vars?: Vars) => string;

/**
 * Source strings are Romanian and double as keys (gettext style); `hu` maps them to Hungarian.
 * Placeholders use {name}. A missing translation falls back to Romanian (caught by `pnpm i18n:check`).
 */
export function translate(locale: Locale, key: string, vars?: Vars): string {
  let s = locale === "hu" ? (hu[key] ?? key) : key;
  if (vars)
    s = s.replace(/\{(\w+)\}/g, (m, k: string, at: number, whole: string) => {
      if (vars[k] === undefined || vars[k] === null) return m;
      const v = String(vars[k]);
      // Hungarian dates end with a dot ("2026. 03. 22."): before the sentence's own dot or a suffix ("-ig") it is dropped,
      // so "napja: {date}." and "{date}-ig" never print "22.." or "22.-ig".
      const next = whole[at + m.length];
      return locale === "hu" && v.endsWith(".") && (next === "." || next === "-") ? v.slice(0, -1) : v;
    });
  return s;
}

export function makeT(locale: Locale): T {
  return (key, vars) => translate(locale, key, vars);
}

/** Romanian numerals: 1 membru · 2–19 membri · 20+ de membri. Hungarian keeps the noun singular after a number. */
export function plural(locale: Locale, n: number, one: string, few: string, many?: string): string {
  if (locale === "hu") return translate(locale, n === 1 ? one : few, { n: n.toLocaleString("hu-HU") });
  const rest = n % 100;
  const key = n === 1 ? one : n !== 0 && rest > 0 && rest < 20 ? few : (many ?? few);
  return translate(locale, key, { n: n.toLocaleString("ro-RO") });
}
