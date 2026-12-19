"use client";
import { PrinterIcon } from "@phosphor-icons/react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { LOCALE_NAMES, LOCALES, type Locale } from "@/i18n/config";
import { makeT } from "@/i18n/translate";

/** Screen-only bar above a print document. The RO | HU switch reprints the same document in the other language via ?lang=. */
export function PrintToolbar({ title, locale }: { title: string; locale: Locale }) {
  const t = makeT(locale);
  const router = useRouter();
  return (
    <div className="no-print sticky top-0 z-10 mb-6 flex flex-wrap items-center justify-between gap-3 border-b border-border bg-background px-8 py-3 print:hidden mobile:mb-2 mobile:gap-2 mobile:px-4 mobile:py-2.5">
      <span className="text-base text-muted-foreground mobile:w-full mobile:text-xs">{t("{title} · format A4", { title })}</span>
      <div className="flex items-center gap-2 mobile:w-full mobile:flex-wrap">
        <div className="inline-flex rounded-md border border-border p-0.5 text-base" role="radiogroup" aria-label={t("Limba documentului")}>
          {LOCALES.map((l) => (
            <button
              key={l}
              type="button"
              role="radio"
              aria-checked={locale === l}
              title={LOCALE_NAMES[l]}
              onClick={() => {
                if (l === locale) return;
                const url = new URL(window.location.href);
                url.searchParams.set("lang", l);
                router.replace(url.pathname + url.search);
              }}
              className={`h-9 rounded-md px-2 font-medium uppercase transition-colors ${locale === l ? "bg-brand-soft text-brand" : "text-muted-foreground hover:text-foreground"}`}
            >
              {l}
            </button>
          ))}
        </div>
        <Button variant="ghost" onClick={() => window.close()}>
          {t("Închide")}
        </Button>
        <Button onClick={() => window.print()} className="mobile:w-full">
          <PrinterIcon /> {t("Tipărește sau salvează PDF")}
        </Button>
      </div>
    </div>
  );
}
