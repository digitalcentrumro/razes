"use client";
import { CaretDownIcon } from "@phosphor-icons/react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { setLocaleCookie, useLocale, useT } from "@/i18n/client";
import { LOCALE_NAMES, LOCALES, type Locale } from "@/i18n/config";
import { cn } from "@/lib/utils";
import { applyTextSize, TEXT_SIZES } from "./text-size";

/**
 * One small "Aa · RO" button for everything about how the page reads: the language and the text size. It opens a
 * panel with both choices spelled out, so the header stays uncluttered while both stay one click away everywhere.
 */
export function DisplaySettings({ className }: { className?: string }) {
  const t = useT();
  const locale = useLocale();
  return (
    <Popover>
      <PopoverTrigger
        aria-label={`${t("Limba și mărimea textului")} · ${LOCALE_NAMES[locale]}`}
        title={t("Limba și mărimea textului")}
        className={cn(
          "inline-flex h-10 items-center gap-2 rounded-md border border-border bg-card px-3 text-base text-foreground hover:bg-secondary",
          className,
        )}
      >
        <span aria-hidden className="font-heading text-[1.15rem] leading-none font-semibold">
          Aa
        </span>
        <span aria-hidden className="text-muted-foreground">
          ·
        </span>
        <span className="font-medium uppercase">{locale}</span>
        <CaretDownIcon aria-hidden className="size-3.5 text-muted-foreground" />
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[21rem] gap-4 p-4 text-base">
        <DisplaySettingsPanel />
      </PopoverContent>
    </Popover>
  );
}

/** The two choices themselves (language, text size); also shown inline in the phone menu. */
export function DisplaySettingsPanel() {
  const t = useT();
  const locale = useLocale();
  const router = useRouter();
  const [size, setSize] = useState("md");
  useEffect(() => setSize(document.documentElement.dataset.text ?? "md"), []);
  const chooseLocale = (l: Locale) => {
    if (l === locale) return;
    setLocaleCookie(l);
    document.documentElement.lang = l;
    router.refresh();
  };
  const option = (active: boolean) =>
    cn(
      "rounded-md border px-3 font-medium transition-colors",
      active ? "border-brand bg-brand-soft text-brand" : "border-border bg-card text-foreground hover:bg-secondary",
    );
  return (
    <>
      <div role="radiogroup" aria-label="Limba / Nyelv">
        <div className="mb-2 font-semibold">{t("Limba")}</div>
        <div className="grid grid-cols-2 gap-2">
          {LOCALES.map((l) => (
            <button
              key={l}
              type="button"
              role="radio"
              lang={l}
              aria-checked={locale === l}
              onClick={() => chooseLocale(l)}
              className={cn("h-11", option(locale === l))}
            >
              {LOCALE_NAMES[l]}
            </button>
          ))}
        </div>
      </div>
      <div role="radiogroup" aria-label={t("Mărimea textului")}>
        <div className="mb-2 font-semibold">{t("Mărimea textului")}</div>
        <div className="grid grid-cols-3 gap-2">
          {TEXT_SIZES.map((s) => (
            <button
              key={s.id}
              type="button"
              role="radio"
              aria-checked={size === s.id}
              onClick={() => {
                setSize(s.id);
                applyTextSize(s.id);
              }}
              className={cn("flex h-[4.5rem] flex-col items-center justify-end gap-1.5 pb-2.5", option(size === s.id))}
            >
              <span aria-hidden className={cn("font-heading leading-none font-semibold", s.glyph)}>
                A
              </span>
              <span className="text-[0.8125rem] leading-none whitespace-nowrap">{t(s.short)}</span>
            </button>
          ))}
        </div>
      </div>
    </>
  );
}
