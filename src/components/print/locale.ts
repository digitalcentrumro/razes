import "server-only";
import { isLocale, type Locale } from "@/i18n/config";
import { getT } from "@/i18n/server";
import { makeT, type T } from "@/i18n/translate";

/** Print documents follow the UI language; `?lang=ro|hu` prints a copy in the other language. */
export async function getPrintT(searchParams?: Promise<{ lang?: string }>): Promise<{ t: T; locale: Locale }> {
  const sp = searchParams ? await searchParams : undefined;
  if (sp && isLocale(sp.lang)) return { t: makeT(sp.lang), locale: sp.lang };
  return getT();
}
