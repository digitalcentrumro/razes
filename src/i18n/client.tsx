"use client";
import { CaretDownIcon, GlobeIcon } from "@phosphor-icons/react";
import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo } from "react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { LOCALE_COOKIE, LOCALE_NAMES, LOCALES, type Locale } from "./config";
import { makeT, plural, type T } from "./translate";

const Ctx = createContext<{ locale: Locale; t: T }>({ locale: "ro", t: makeT("ro") });

export function I18nProvider({ locale, children }: { locale: Locale; children: React.ReactNode }) {
  const value = useMemo(() => ({ locale, t: makeT(locale) }), [locale]);
  // Persist the detected language (e.g. from the browser) so every later request and client toast agree.
  useEffect(() => {
    if (!document.cookie.includes(`${LOCALE_COOKIE}=`)) setLocaleCookie(locale);
  }, [locale]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useT() {
  return useContext(Ctx).t;
}

export function useLocale() {
  return useContext(Ctx).locale;
}

export function usePlural() {
  const { locale } = useContext(Ctx);
  return useCallback((n: number, one: string, few: string, many?: string) => plural(locale, n, one, few, many), [locale]);
}

export function setLocaleCookie(locale: Locale) {
  // biome-ignore lint/suspicious/noDocumentCookie: plain preference cookie, read on the server
  document.cookie = `${LOCALE_COOKIE}=${locale}; path=/; max-age=31536000; samesite=lax`;
}

/**
 * Language menu: a globe with the current language's own name ("Română ▾"), opening "Română" / "Magyar". Saves the
 * choice for a year and re-renders server components in the new language. Deliberately unlike the A A A text-size
 * buttons, so the two controls are never confused.
 */
export function LanguageSwitcher({ className }: { className?: string }) {
  const { locale } = useContext(Ctx);
  const router = useRouter();
  const choose = (l: string) => {
    if (l === locale || !(LOCALES as readonly string[]).includes(l)) return;
    setLocaleCookie(l as Locale);
    document.documentElement.lang = l;
    router.refresh();
  };
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`Limba / Nyelv: ${LOCALE_NAMES[locale]}`}
        className={`inline-flex h-10 items-center gap-2 rounded-md border border-border bg-card px-3 text-base font-medium text-foreground hover:bg-secondary ${className ?? ""}`}
      >
        <GlobeIcon className="size-[1.15rem] text-muted-foreground" />
        {LOCALE_NAMES[locale]}
        <CaretDownIcon className="size-3.5 text-muted-foreground" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-[11rem]">
        <DropdownMenuRadioGroup value={locale} onValueChange={(v) => choose(String(v))}>
          {LOCALES.map((l) => (
            <DropdownMenuRadioItem key={l} value={l} lang={l} className="min-h-10 px-3 text-base">
              {LOCALE_NAMES[l]}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
