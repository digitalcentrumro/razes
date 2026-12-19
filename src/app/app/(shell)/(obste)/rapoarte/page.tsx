import { MicrosoftExcelLogoIcon } from "@phosphor-icons/react/dist/ssr";
import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/app/page-header";
import { ReportTable } from "@/components/app/report-table";
import { ContactFill } from "@/components/registry/contact-fill";
import { Button } from "@/components/ui/button";
import { statusLabel } from "@/i18n/ro";
import { getT } from "@/i18n/server";
import { plural, type T } from "@/i18n/translate";
import { formatShare } from "@/lib/domain/shares";
import { fmtDate, fmtFixed } from "@/lib/format";
import { canWrite } from "@/server/actions/_run";
import { ATTENDANCE_LAST, reportData } from "@/server/reports";
import { requireOrg } from "@/server/session";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t("Rapoarte") };
}

/** Ready-made reports from the register, the assemblies and the distributions, each with its Excel export. */
export default async function ReportsPage() {
  const { orgId, role } = await requireOrg();
  const writer = canWrite(role);
  const missingText = (fields: string[]) => fields.map((f) => (f === "locality" ? t("localitate") : f === "address" ? t("adresă") : t("telefon"))).join(", ");
  const { t, locale } = await getT();
  const d = await reportData(orgId);
  const egal = d.profile?.registerMode === "egalitarian";
  const unit = d.profile?.shareUnit ?? t("cote");
  const dec = d.profile?.shareDecimals ?? 2;
  const sh = (u: number) => `${formatShare(u, dec, locale)} ${unit}`;
  const lei = (n: number) => `${fmtFixed(n, 2, locale)} ${t("lei")}`;
  const excel = (tip: string, extra = "") => `/api/export/xlsx?ce=raport&tip=${tip}${extra}`;
  const people = (n: number) => plural(locale, n, "1 membru", "{n} membri", "{n} de membri");
  const sections = [
    ["localitati", egal ? t("Membri pe localități") : t("Membri și cote pe localități")],
    ...(egal ? [] : [["mosteniri", t("Moșteniri de înregistrat")]]),
    ["date-lipsa", t("Date de contact lipsă")],
    ["prezenta", t("Prezența la adunări")],
    ["predari", t("Împărțiri nepredate")],
    ["dividende", t("Dividende pe ani")],
  ];

  return (
    <>
      <PageHeader
        title={t("Rapoarte")}
        description={t(
          "Situații gata făcute din registru, adunări și împărțiri, la zi. Fiecare se poate descărca în Excel, cu toate rândurile, pentru consiliu, cenzori sau contabil.",
        )}
      />
      <nav aria-label={t("Rapoarte")} className="mb-8 flex flex-wrap gap-2">
        {sections.map(([id, label]) => (
          <a key={id} href={`#${id}`} className="rounded-full border border-border px-3.5 py-1.5 text-base hover:border-input hover:bg-accent">
            {label}
          </a>
        ))}
      </nav>

      <Report
        id="localitati"
        title={sections[0][1]}
        text={
          egal
            ? t("Câți membri sunt pe tabel în fiecare sat și câți au doar înscrierea (minori, ieșiți).")
            : t("Câți membri și ce cote are fiecare sat, ca procent din totalul obștii.")
        }
        excel={excel("localitati")}
        t={t}
      >
        <ReportTable
          id="localitati-tabel"
          head={egal ? [t("Localitate"), t("Pe tabel"), t("Înscriși")] : [t("Localitate"), t("Membri"), t("Cu cote"), t("Cote"), t("Din totalul obștii")]}
          right={egal ? [1, 2] : [1, 2, 3, 4]}
          rows={d.localities.map((r) =>
            egal
              ? [r.locality ?? t("fără localitate"), String(r.holders), String(r.members)]
              : [r.locality ?? t("fără localitate"), String(r.members), String(r.holders), sh(r.units), `${fmtFixed(r.pct, 2, locale)} %`],
          )}
          empty={t("Registrul este gol.")}
        />
      </Report>

      {!egal && (
        <Report
          id="mosteniri"
          title={t("Moșteniri de înregistrat")}
          text={t(
            "Membri decedați sau cu succesiunea în curs care încă țin cote: nu votează și nu primesc lemne până nu se înregistrează moștenirea, cu certificatul.",
          )}
          excel={excel("mosteniri")}
          count={d.successions.length ? people(d.successions.length) : null}
          t={t}
        >
          <ReportTable
            id="mosteniri-tabel"
            head={[t("Nr."), t("Nume"), t("Localitate"), t("Stare"), t("Cotă"), ""]}
            right={[0, 4]}
            rows={d.successions.map((r) => [
              String(r.registryNo),
              <Link key="n" href={`/app/membri/${r.id}`} className="font-medium hover:underline">
                {r.fullName}
              </Link>,
              r.locality ?? "",
              t(statusLabel[r.status] ?? r.status),
              sh(r.units),
              <Link key="a" href={`/app/mutatii/nou?tip=mostenire&membru=${r.id}`} className="text-brand underline underline-offset-2">
                {t("Înregistrează moștenirea")}
              </Link>,
            ])}
            empty={t("Nicio moștenire de înregistrat. Toate cotele sunt pe numele unor membri activi.")}
          />
        </Report>
      )}

      <Report
        id="date-lipsa"
        title={t("Date de contact lipsă")}
        text={t(
          "Membri fără localitate, adresă sau telefon. Pentru convocarea prin poștă sau telefon, completați-le direct de aici, cu „Completează”, sau pe toate odată din Excel (Actualizez membrii existenți).",
        )}
        excel={excel("date-lipsa")}
        count={
          d.missing.rows.length
            ? t("fără localitate: {a} · fără adresă: {b} · fără telefon: {c}", { a: d.missing.locality, b: d.missing.address, c: d.missing.phone })
            : null
        }
        t={t}
      >
        <ReportTable
          id="date-lipsa-tabel"
          head={[t("Nr."), t("Nume"), t("Localitate"), t("Ce lipsește"), ...(writer ? [""] : [])]}
          right={[0]}
          mobileHide={[2, 3]}
          rows={d.missing.rows.map((r) => [
            String(r.registryNo),
            <div key="n">
              <Link href={`/app/membri/${r.id}`} className="font-medium hover:underline">
                {r.fullName}
              </Link>
              <div className="hidden text-xs text-muted-foreground mobile:block">{t("lipsă: {list}", { list: missingText(r.missing) })}</div>
            </div>,
            r.locality ?? "",
            missingText(r.missing),
            ...(writer ? [<ContactFill key="fill" m={r} />] : []),
          ])}
          empty={t("Toți membrii au localitate, adresă și telefon.")}
        />
      </Report>

      <Report
        id="prezenta"
        title={t("Prezența la adunări")}
        text={t(
          "Prezența la ultimele {n} adunări încheiate și membrii care au fost pe lista de prezență, dar n-au venit niciodată (nici prin mandatar). Pe ei merită să-i căutați înaintea adunării următoare.",
          { n: ATTENDANCE_LAST },
        )}
        excel={excel("prezenta")}
        t={t}
      >
        <ReportTable
          id="prezenta-tabel"
          head={[t("Adunarea"), t("Data"), t("Prezenți"), t("Pe listă"), t("Prezență")]}
          right={[2, 3, 4]}
          rows={d.attendance.assemblies.map((a) => [
            <Link key="a" href={`/app/adunari/${a.id}`} className="font-medium hover:underline">
              {a.title}
            </Link>,
            fmtDate(a.heldAt, locale),
            String(a.present),
            String(a.total),
            `${fmtFixed(a.pct, 1, locale)} %`,
          ])}
          empty={t("Nicio adunare încheiată încă.")}
        />
        {d.attendance.assemblies.length > 0 && (
          <>
            <h3 className="mt-6 mb-2 font-semibold">
              {t("N-au venit la niciuna")} <span className="font-normal text-muted-foreground">· {people(d.attendance.neverCame.length)}</span>
            </h3>
            <ReportTable
              id="prezenta-absenti-tabel"
              head={[t("Nr."), t("Nume"), t("Localitate"), t("Adunări la care a fost convocat")]}
              right={[0, 3]}
              rows={d.attendance.neverCame.map((r) => [
                String(r.registryNo),
                <Link key="n" href={`/app/membri/${r.id}`} className="font-medium hover:underline">
                  {r.fullName}
                </Link>,
                r.locality ?? "",
                String(r.lists),
              ])}
              empty={t("Fiecare membru convocat a venit cel puțin o dată.")}
            />
          </>
        )}
      </Report>

      <Report id="predari" title={t("Împărțiri nepredate")} text={t("Împărțirile aprobate la care nu toți beneficiarii și-au primit partea.")} t={t}>
        <ReportTable
          id="predari-tabel"
          head={[t("Împărțirea"), t("Predate"), t("Rămase"), ""]}
          right={[1, 2]}
          rows={d.undelivered.map((x) => [
            <Link key="t" href={`/app/impartiri/${x.id}`} className="font-medium hover:underline">
              {x.title}
            </Link>,
            `${x.delivered} / ${x.recipients}`,
            String(x.recipients - x.delivered),
            <Link key="p" href={`/app/impartiri/${x.id}/predare`} className="text-brand underline underline-offset-2">
              {t("Predare pe telefon")}
            </Link>,
          ])}
          empty={t("Toate împărțirile aprobate au fost predate.")}
        />
      </Report>

      <Report
        id="dividende"
        title={t("Dividende pe ani")}
        text={t(
          "Sumele împărțite în bani din împărțirile aprobate, pe anul în care au fost calculate: brut, impozit reținut și net. Excelul fiecărui an are câte un rând pentru fiecare membru, pentru contabil.",
        )}
        t={t}
      >
        <ReportTable
          id="dividende-tabel"
          head={[t("Anul"), t("Împărțiri"), t("Beneficiari"), t("Brut"), t("Impozit reținut"), t("Net"), ""]}
          right={[1, 2, 3, 4, 5]}
          rows={d.dividends.map((y) => [
            String(y.year),
            String(y.distributions),
            String(y.recipients),
            lei(y.gross),
            lei(y.tax),
            lei(y.net),
            <a key="x" href={excel("dividende", `&an=${y.year}`)} className="inline-flex items-center gap-1 text-brand underline underline-offset-2" download>
              <MicrosoftExcelLogoIcon className="size-4" /> {t("Pe membri")}
            </a>,
          ])}
          empty={t("Nicio împărțire de bani aprobată încă.")}
        />
      </Report>
    </>
  );
}

function Report({
  id,
  title,
  text,
  excel,
  count,
  t,
  children,
}: {
  id: string;
  title: string;
  text: string;
  excel?: string;
  count?: string | null;
  t: T;
  children: React.ReactNode;
}) {
  return (
    <section id={id} className="mb-12 scroll-mt-20 mobile:mb-9">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
        <div className="min-w-0 flex-[1_1_28rem]">
          <h2 className="text-section font-semibold">
            {title}
            {count && <span className="ml-2 text-base font-normal text-muted-foreground">· {count}</span>}
          </h2>
          <p className="mt-1 max-w-[75ch] text-base text-muted-foreground">{text}</p>
        </div>
        {excel && (
          <Button variant="outline" size="sm" render={<a href={excel} download />}>
            <MicrosoftExcelLogoIcon /> {t("Export Excel")}
          </Button>
        )}
      </div>
      {children}
    </section>
  );
}
