import { notFound } from "next/navigation";
import { DocShell, Signatures } from "@/components/print/doc";
import { getPrintT } from "@/components/print/locale";
import { PrintToolbar } from "@/components/print/toolbar";
import { plural, type T } from "@/i18n/translate";
import { fmtDate, todayIso } from "@/lib/format";
import { annualTable, getProfile } from "@/server/repo";
import { requireOrg } from "@/server/session";

type Row = { id: string; registryNo: number; fullName: string; locality: string | null; birthDate: string | null };
type MoveRow = Row & { status: string; date: string; docType: string | null; docNumber: string | null; docDate: string | null };

/**
 * Yearly update of the owners' table of an egalitarian commons (obște devălmașă), to be approved by the
 * general assembly and deposited at the court that keeps the association's register.
 */
export default async function PrintAnnualTable({ searchParams }: { searchParams: Promise<{ an?: string; lang?: string }> }) {
  const { orgId } = await requireOrg();
  const sp = await searchParams;
  const { t, locale } = await getPrintT(Promise.resolve(sp));
  const p = await getProfile(orgId);
  if (!p || p.registerMode !== "egalitarian") notFound();
  const today = todayIso();
  const thisYear = Number(today.slice(0, 4));
  // Same years as the app page (Tabel anual), so every year shown there can be printed.
  const year = /^\d{4}$/.test(sp.an ?? "") && Math.abs(Number(sp.an) - thisYear) <= 50 ? Number(sp.an) : thisYear;
  const data = await annualTable(orgId, year, today);
  const d = (iso: string | null | undefined) => (iso ? fmtDate(iso, locale) : "—");
  const act = (r: MoveRow) =>
    [r.docType, r.docNumber ? `${t("nr.")} ${r.docNumber}` : null, r.docDate ? t("din {date}", { date: d(r.docDate) }) : null].filter(Boolean).join(" ") || "—";
  const title = t("Tabelul nominal al membrilor (proprietarilor) obștii");

  return (
    <>
      <PrintToolbar title={title} locale={locale} />
      <DocShell org={p} locale={locale} title={title} subtitle={t("Actualizare pentru anul {year}", { year })}>
        <p>
          {t(
            "Tabelul cuprinde membrii cu drept egal în obște, actualizat pentru anul {year}: persoanele care au împlinit 18 ani și au fost înscrise, persoanele ieșite de pe tabel (deces sau alt motiv) și lista completă a membrilor la zi.",
            { year },
          )}
        </p>
        <table className="mt-4 w-full max-w-[420px] text-[12.5px]">
          <tbody className="[&_td]:py-0.5 [&_td:last-child]:text-right [&_td:last-child]:font-semibold [&_td:last-child]:tabular">
            <tr>
              <td>{t("Membri intrați pe tabel în {year}", { year })}</td>
              <td>{data.entered.length}</td>
            </tr>
            <tr>
              <td>{t("Membri ieșiți de pe tabel în {year}", { year })}</td>
              <td>{data.left.length}</td>
            </tr>
            <tr className="border-t border-foreground/40">
              <td>{t("Total membri pe tabel la {date}", { date: d(data.asOf) })}</td>
              <td>{data.tableAsOf.length}</td>
            </tr>
          </tbody>
        </table>

        <Section n="I" title={t("Membri intrați pe tabel în {year}", { year })} t={t}>
          {data.entered.length > 0 && (
            <MovesTable rows={data.entered} t={t} dateLabel={t("Data intrării")} actLabel={t("Actul / hotărârea AGA")} d={d} act={act} />
          )}
        </Section>

        <Section n="II" title={t("Membri ieșiți de pe tabel în {year}", { year })} t={t}>
          {data.left.length > 0 && (
            <MovesTable
              rows={data.left}
              t={t}
              dateLabel={t("Data ieșirii")}
              actLabel={t("Motivul și actul")}
              d={d}
              act={(r) => `${r.status === "deceased" ? t("Deces") : t("Altă ieșire")} · ${act(r)}`}
            />
          )}
        </Section>

        <Section n="III" title={t("Tabelul complet al membrilor la {date}", { date: d(data.asOf) })} t={t} pageBreak>
          {data.tableAsOf.length > 0 && (
            <table className="w-full border-collapse text-[11.5px]">
              <thead className="[display:table-header-group]">
                <tr className="border-y border-foreground/60 text-left">
                  <th className="w-[12mm] py-1.5 pr-2 text-right font-medium">{t("Nr. crt.")}</th>
                  <th className="w-[16mm] py-1.5 pr-2 text-right font-medium">{t("Nr. registru")}</th>
                  <th className="py-1.5 pr-2 font-medium">{t("Nume și prenume")}</th>
                  <th className="py-1.5 pr-2 font-medium">{t("Localitate")}</th>
                  <th className="w-[26mm] py-1.5 font-medium">{t("Data nașterii")}</th>
                </tr>
              </thead>
              <tbody>
                {data.tableAsOf.map((r, i) => (
                  <tr key={r.id} className="break-inside-avoid border-b border-border">
                    <td className="py-1 pr-2 text-right tabular">{i + 1}</td>
                    <td className="py-1 pr-2 text-right tabular">{r.registryNo}</td>
                    <td className="py-1 pr-2">{r.fullName}</td>
                    <td className="py-1 pr-2">{r.locality ?? ""}</td>
                    <td className="py-1 tabular">{d(r.birthDate)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <p className="mt-3 font-medium">
            {plural(locale, data.tableAsOf.length, "Total: 1 membru pe tabel.", "Total: {n} membri pe tabel.", "Total: {n} de membri pe tabel.")}
          </p>
        </Section>

        {/* One block: the approval sentence, the signatures and the stamp never end up on different pages. */}
        <div className="break-inside-avoid">
          <p className="mt-10">
            {t(
              "Prezentul tabel a fost aprobat de adunarea generală prin hotărârea nr. ________ din ______________ și se depune la judecătorie, la dosarul asociației.",
            )}
          </p>
          <Signatures locale={locale} left={t("Președinte")} right={t("Secretar")} />
          <div className="mt-10 flex justify-end">
            <div className="flex size-28 items-center justify-center rounded-full border border-dashed border-foreground/40 text-center text-[11px] text-muted-foreground">
              {t("L.S.")}
            </div>
          </div>
        </div>
      </DocShell>
    </>
  );
}

function Section({ n, title, t, pageBreak, children }: { n: string; title: string; t: T; pageBreak?: boolean; children?: React.ReactNode }) {
  const empty = !children || (Array.isArray(children) && children.every((c) => !c));
  return (
    <section className={`mt-9 ${pageBreak ? "print:break-before-page" : ""}`}>
      <h2 className="mb-2 text-[14px] font-semibold">
        {n}. {title}
      </h2>
      {empty ? <p className="text-muted-foreground">{t("Nu este cazul.")}</p> : children}
    </section>
  );
}

function MovesTable({
  rows,
  t,
  dateLabel,
  actLabel,
  d,
  act,
}: {
  rows: MoveRow[];
  t: T;
  dateLabel: string;
  actLabel: string;
  d: (iso: string | null | undefined) => string;
  act: (r: MoveRow) => string;
}) {
  return (
    <table className="w-full border-collapse text-[11.5px]">
      <thead className="[display:table-header-group]">
        <tr className="border-y border-foreground/60 text-left align-bottom">
          {/* Millimetres (print uses an 11px root): names and villages keep their width, the act takes what is left. */}
          <th className="w-[10mm] py-1.5 pr-2 text-right font-medium">{t("Nr. crt.")}</th>
          <th className="w-[15mm] py-1.5 pr-2 text-right font-medium">{t("Nr. registru")}</th>
          <th className="w-[38mm] py-1.5 pr-2 font-medium">{t("Nume și prenume")}</th>
          <th className="w-[28mm] py-1.5 pr-2 font-medium">{t("Localitate")}</th>
          <th className="w-[22mm] py-1.5 pr-2 font-medium">{t("Data nașterii")}</th>
          <th className="w-[22mm] py-1.5 pr-2 font-medium">{dateLabel}</th>
          <th className="py-1.5 font-medium">{actLabel}</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r, i) => (
          <tr key={`${r.id}-${r.date}`} className="break-inside-avoid border-b border-border align-top">
            <td className="py-1 pr-2 text-right tabular">{i + 1}</td>
            <td className="py-1 pr-2 text-right tabular">{r.registryNo}</td>
            <td className="py-1 pr-2">{r.fullName}</td>
            <td className="py-1 pr-2">{r.locality ?? ""}</td>
            <td className="py-1 pr-2 tabular">{d(r.birthDate)}</td>
            <td className="py-1 pr-2 tabular">{d(r.date)}</td>
            <td className="py-1">{act(r)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
