import "server-only";
import { cookies, headers } from "next/headers";
import { cache } from "react";
import { DEFAULT_LOCALE, isLocale, LOCALE_COOKIE, type Locale } from "./config";
import { makeT } from "./translate";

/** Cookie (set by the RO | HU switch) → browser language → Romanian. */
export const getLocale = cache(async (): Promise<Locale> => {
  const c = (await cookies()).get(LOCALE_COOKIE)?.value;
  if (isLocale(c)) return c;
  const accept = (await headers()).get("accept-language") ?? "";
  return /^\s*hu\b/i.test(accept) ? "hu" : DEFAULT_LOCALE;
});

export async function getT() {
  const locale = await getLocale();
  return { t: makeT(locale), locale };
}

/** For route handlers / auth callbacks that only have a Request. */
export function localeFromRequest(req?: Request | null): Locale {
  const cookie = req?.headers.get("cookie") ?? "";
  const m = new RegExp(`${LOCALE_COOKIE}=(ro|hu)`).exec(cookie);
  if (m && isLocale(m[1])) return m[1];
  return /^\s*hu\b/i.test(req?.headers.get("accept-language") ?? "") ? "hu" : DEFAULT_LOCALE;
}
