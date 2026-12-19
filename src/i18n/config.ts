export const LOCALES = ["ro", "hu"] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "ro";
export const LOCALE_COOKIE = "razes_lang";
export const LOCALE_NAMES: Record<Locale, string> = { ro: "Română", hu: "Magyar" };
export const INTL_LOCALE: Record<Locale, string> = { ro: "ro-RO", hu: "hu-HU" };

export function isLocale(v: unknown): v is Locale {
  return typeof v === "string" && (LOCALES as readonly string[]).includes(v);
}
