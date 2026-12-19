import { CaretLeftIcon, CaretRightIcon, PrinterIcon } from "@phosphor-icons/react/dist/ssr";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Help } from "@/components/app/help";
import { PageHeader } from "@/components/app/page-header";
import { AdmitList, RecordExit } from "@/components/egalitarian/annual-update";
import { Button } from "@/components/ui/button";
import { getT } from "@/i18n/server";
import { ADULT_AGE } from "@/lib/domain/egalitarian";
import { fmtDate } from "@/lib/format";
import { annualTable, getProfile } from "@/server/repo";
import { requireOrg } from "@/server/session";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t("Actualizarea anuală a tabelului") };
}

export default async function AnnualTablePage({ searchParams }: { searchParams: Promise<{ an?: string }> }) {
  const { orgId } = await requireOrg();
  const { t, locale } = await getT();
  const profile = await getProfile(orgId);
  if (profile?.registerMode !== "egalitarian") redirect("/app");
  const thisYear = new Date().getFullYear();
  const sp = await searchParams;
  const year = /^\d{4}$/.test(sp.an ?? "") && Math.abs(Number(sp.an) - thisYear) <= 50 ? Number(sp.an) : thisYear;
  const data = await annualTable(orgId, year);
  // Minors who reach 18 by the end of the year and are not on the table yet (incl. earlier years, not admitted).
  const candidates = data.minors
    .filter((m) => m.birthDate && Number(m.birthDate.slice(0, 4)) + ADULT_AGE <= year)
    .sort((a, b) => (a.birthDate ?? "").localeCompare(b.birthDate ?? ""));
  const pick = data.table.map((r) => ({ id: r.id, fullName: r.fullName, registryNo: r.registryNo, units: r.units, status: r.status, locality: r.locality }));

  return (
    <>
      <PageHeader
        eyebrow={t("Tabelul proprietarilor")}
        title={
          <span className="inline-flex flex-wrap items-center gap-2.5">
            {t("Actualizarea anuală a tabelului")} <Help topic="tabelAnual" />
          </span>
        }
        description={t(
          "O dată pe an, tabelul depus la judecătorie se actualizează: intră cei care împlinesc 18 ani și ies cei decedați. Aici le înregistrezi, fiecare cu actul lui, iar Răzeș pregătește tabelul de depus.",
        )}
        actions={
          <div className="flex flex-wrap items-center gap-2 mobile:w-full">
            <div className="flex items-center rounded-md border border-border">
              <Link
                href={`/app/tabel-anual?an=${year - 1}`}
                aria-label={t("Anul anterior")}
                className="flex size-11 items-center justify-center hover:bg-accent"
              >
                <CaretLeftIcon className="size-4" />
              </Link>
              <span className="px-2 text-base font-medium tabular">{year}</span>
              <Link
                href={`/app/tabel-anual?an=${year + 1}`}
                aria-label={t("Anul următor")}
                className="flex size-11 items-center justify-center hover:bg-accent"
              >
                <CaretRightIcon className="size-4" />
              </Link>
            </div>
            <Button render={<Link href={`/print/tabel-anual?an=${year}`} target="_blank" />}>
              <PrinterIcon /> {t("Tipărește tabelul pentru judecătorie")}
            </Button>
          </div>
        }
      />

      <div className="grid grid-cols-2 @min-[55rem]:grid-cols-4 gap-px overflow-hidden rounded-lg border border-border bg-border">
        <Stat label={t("Pe tabel acum")} value={data.table.length} href="/app/membri?stare=active" />
        <Stat label={t("Intrați în {year}", { year })} value={data.entered.length} />
        <Stat label={t("Ieșiți în {year}", { year })} value={data.left.length} />
        <Stat label={t("Minori în evidență")} value={data.minors.length} href="/app/membri?stare=minor" />
      </div>

      <section className="mt-10 mobile:mt-8">
        <h2 className="text-section font-semibold">{t("Intră pe tabel în {year}", { year })}</h2>
        <p className="mb-3 text-base text-muted-foreground">
          {t("Minorii care împlinesc 18 ani până la sfârșitul anului. Bifează-i pe cei aprobați de adunarea generală și înscrie-i pe tabel.")}
        </p>
        <AdmitList candidates={candidates} year={year} />
      </section>

      <section id="iesiri" className="mt-10 mobile:mt-8 scroll-mt-20">
        <div className="mb-3 flex items-end justify-between gap-6 mobile:flex-wrap mobile:gap-3">
          <div>
            <h2 className="text-section font-semibold">{t("Au ieșit de pe tabel în {year}", { year })}</h2>
            <p className="text-base text-muted-foreground">{t("Decese și alte ieșiri, cu actul lor. Dreptul nu se moștenește.")}</p>
          </div>
          <RecordExit members={pick} />
        </div>
        <PersonList
          rows={data.left}
          empty={t("Nicio ieșire înregistrată în {year}.", { year })}
          t={t}
          locale={locale}
          extra={(r) => (r.deathDate ? t("decedat pe {date}", { date: fmtDate(r.deathDate, locale) }) : null)}
        />
      </section>

      <section className="mt-10 mobile:mt-8">
        <h2 className="mb-3 text-section font-semibold">{t("Au intrat pe tabel în {year}", { year })}</h2>
        <PersonList rows={data.entered} empty={t("Nicio intrare înregistrată în {year}.", { year })} t={t} locale={locale} />
      </section>
    </>
  );
}

type Line = {
  id: string;
  registryNo: number;
  fullName: string;
  locality: string | null;
  birthDate: string | null;
  deathDate: string | null;
  date: string;
  docType: string | null;
  docNumber: string | null;
  docDate: string | null;
};

function PersonList({
  rows,
  empty,
  t,
  locale,
  extra,
}: {
  rows: Line[];
  empty: string;
  t: Awaited<ReturnType<typeof getT>>["t"];
  locale: "ro" | "hu";
  extra?: (r: Line) => string | null;
}) {
  if (!rows.length) return <p className="rounded-lg border border-dashed border-input px-5 py-6 text-center text-base text-muted-foreground">{empty}</p>;
  return (
    <ul className="divide-y divide-border rounded-lg border border-border">
      {rows.map((r) => (
        <li
          key={`${r.id}-${r.date}`}
          className="flex items-center gap-3 px-4 py-2.5 text-base mobile:flex-wrap mobile:gap-x-2 mobile:gap-y-0.5 mobile:px-3.5 mobile:py-3"
        >
          <span className="w-10 text-right text-xs tabular text-muted-foreground mobile:w-auto">{r.registryNo}</span>
          <Link href={`/app/membri/${r.id}`} className="font-medium hover:underline">
            {r.fullName}
          </Link>
          <span className="text-muted-foreground">{r.locality ?? ""}</span>
          {extra?.(r) && (
            <span className="text-xs text-muted-foreground mobile:w-full">
              <span className="mobile:hidden">· </span>
              {extra(r)}
            </span>
          )}
          <span className="ml-auto text-xs text-muted-foreground mobile:ml-0 mobile:w-full">
            {r.docType ?? t("Fără act")}
            {r.docNumber ? ` ${t("nr.")} ${r.docNumber}` : ""} · {t("în vigoare din {date}", { date: fmtDate(r.date, locale) })}
          </span>
        </li>
      ))}
    </ul>
  );
}

function Stat({ label, value, href }: { label: string; value: number; href?: string }) {
  const body = (
    <>
      <div className="text-base text-muted-foreground mobile:text-xs">{label}</div>
      <div className="mt-1.5 font-heading text-[2rem] leading-none font-semibold tabular tracking-[-0.02em] mobile:text-[1.5rem]">{value}</div>
    </>
  );
  return href ? (
    <Link href={href} className="bg-background px-5 py-4 transition-colors hover:bg-accent/40 mobile:px-3.5 mobile:py-3">
      {body}
    </Link>
  ) : (
    <div className="bg-background px-5 py-4 mobile:px-3.5 mobile:py-3">{body}</div>
  );
}
