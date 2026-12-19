import type { Locale } from "@/i18n/config";
import { makeT } from "@/i18n/translate";
import { fmtDate } from "@/lib/format";

export function DocShell({
  org,
  title,
  subtitle,
  locale,
  children,
}: {
  org: { legalName: string; cif: string | null; county: string | null; locality: string | null; registryInfo: string | null };
  title: string;
  subtitle?: string;
  locale: Locale;
  children: React.ReactNode;
}) {
  const t = makeT(locale);
  return (
    <div
      lang={locale}
      className="document-page mx-auto max-w-[800px] bg-white px-8 pt-8 pb-16 text-[13px] leading-relaxed text-foreground print:max-w-none print:px-0 print:pt-0"
    >
      <header className="mb-8 flex items-start justify-between gap-6 border-b border-foreground pb-4">
        <div>
          <div className="text-[15px] font-semibold">{org.legalName}</div>
          <div className="text-xs text-muted-foreground">
            {[org.locality, org.county && t("jud. {county}", { county: org.county })].filter(Boolean).join(", ")}
            {org.cif ? ` · ${t("CIF {cif}", { cif: org.cif })}` : ""}
          </div>
          {org.registryInfo && <div className="text-xs text-muted-foreground">{org.registryInfo}</div>}
        </div>
        <div className="text-right text-xs text-muted-foreground">
          {t("Generat la {date}", { date: fmtDate(new Date(), locale) })}
          <br />
          {t("cu Răzeș")}
          <br />
          (www.razes.ro)
        </div>
      </header>
      <h1 className="text-center font-heading text-[20px] font-semibold tracking-[-0.01em]">{title}</h1>
      {subtitle && <p className="mt-1 text-center text-muted-foreground">{subtitle}</p>}
      <div className="mt-8">{children}</div>
    </div>
  );
}

export function Signatures({ left, right, locale }: { left: string; right: string; locale: Locale }) {
  const t = makeT(locale);
  return (
    <div className="mt-14 grid grid-cols-2 gap-16 break-inside-avoid">
      {[left, right].map((l) => (
        <div key={l}>
          <div className="text-muted-foreground">{l}</div>
          <div className="mt-10 border-t border-foreground/60 pt-1 text-xs text-muted-foreground">{t("nume, semnătură")}</div>
        </div>
      ))}
    </div>
  );
}

/** Hungarian definite article for a following word: „az” before a vowel, „a” otherwise. */
export function huArticle(word: string, capital = false) {
  const a = /^[aáeéiíoóöőuúüű]/i.test(word.trim()) ? "az" : "a";
  return capital ? a[0].toUpperCase() + a.slice(1) : a;
}

export { rich } from "@/i18n/rich";
