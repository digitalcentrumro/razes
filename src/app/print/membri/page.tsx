import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DocShell, Signatures } from "@/components/print/doc";
import { getPrintT } from "@/components/print/locale";
import { PrintToolbar } from "@/components/print/toolbar";
import { statusLabel } from "@/i18n/ro";
import { getT } from "@/i18n/server";
import { formatPct, formatShare, percentOf } from "@/lib/domain/shares";
import { fmtDate, todayIso } from "@/lib/format";
import { getProfile, listCommoners } from "@/server/repo";
import { requireOrg } from "@/server/session";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t("Lista membrilor"), robots: { index: false } };
}

const STATES = ["active", "succession", "suspended", "deceased", "minor", "exited"];

/** A4 member list for the notice board or the assembly table. `?stare=` filters like the members page. */
export default async function PrintMembers({ searchParams }: { searchParams: Promise<{ lang?: string; stare?: string }> }) {
  const { orgId } = await requireOrg();
  const sp = await searchParams;
  const { t, locale } = await getPrintT(Promise.resolve(sp));
  const [p, all] = await Promise.all([getProfile(orgId), listCommoners(orgId)]);
  if (!p) notFound();
  const egal = p.registerMode === "egalitarian";
  const stare = sp.stare && STATES.includes(sp.stare) ? sp.stare : null;
  const rows = stare ? all.filter((r) => r.status === stare) : egal ? all.filter((r) => r.units > 0) : all;
  const total = all.reduce((a, r) => a + r.units, 0);
  const shown = rows.reduce((a, r) => a + r.units, 0);
  const today = todayIso();
  const title = egal ? t("Tabelul proprietarilor") : t("Lista membrilor și a cotelor");
  return (
    <>
      <PrintToolbar title={title} locale={locale} />
      <DocShell
        org={p}
        locale={locale}
        title={title}
        subtitle={[t("la data de {date}", { date: fmtDate(today, locale) }), stare ? t(statusLabel[stare]) : null].filter(Boolean).join(" · ")}
      >
        <table className="w-full border-collapse text-[11.5px]">
          <thead className="[display:table-header-group]">
            <tr className="border-y border-foreground/60 text-left align-bottom">
              <th className="w-[11mm] py-1.5 pr-2 text-right font-medium">{t("Nr.")}</th>
              <th className="py-1.5 pr-2 font-medium">{t("Nume și prenume")}</th>
              <th className="py-1.5 pr-2 font-medium">{t("Localitate")}</th>
              {egal ? (
                <th className="w-[26mm] py-1.5 pr-2 font-medium">{t("Data nașterii")}</th>
              ) : (
                <>
                  <th className="w-[26mm] py-1.5 pr-2 text-right font-medium">{t("Cotă ({unit})", { unit: p.shareUnit })}</th>
                  <th className="w-[20mm] py-1.5 pr-2 text-right font-medium">{t("Procent")}</th>
                </>
              )}
              {stare ? null : <th className="w-[40mm] py-1.5 pl-[3mm] font-medium">{t("Stare")}</th>}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="break-inside-avoid border-b border-border align-top">
                <td className="py-1 pr-2 text-right tabular">{r.registryNo}</td>
                <td className="py-1 pr-2">{r.fullName}</td>
                <td className="py-1 pr-2">{r.locality ?? ""}</td>
                {egal ? (
                  <td className="py-1 pr-2 tabular">{r.birthDate ? fmtDate(r.birthDate, locale) : ""}</td>
                ) : (
                  <>
                    <td className="py-1 pr-2 text-right tabular">{formatShare(r.units, p.shareDecimals, locale)}</td>
                    <td className="py-1 pr-2 text-right tabular">{formatPct(percentOf(r.units, total), 3, locale)}</td>
                  </>
                )}
                {stare ? null : <td className="py-1 pl-[3mm]">{t(statusLabel[r.status] ?? r.status)}</td>}
              </tr>
            ))}
          </tbody>
          {/* A body, not a tfoot: browsers repeat a tfoot on every printed page, where a grand total reads as a page subtotal. */}
          <tbody>
            <tr className="border-t border-foreground/60 font-semibold">
              <td />
              <td className="py-1.5 pr-2" colSpan={2}>
                {t("Total: {n} persoane", { n: rows.length })}
              </td>
              {egal ? (
                <td />
              ) : (
                <>
                  <td className="py-1.5 pr-2 text-right tabular">{formatShare(shown, p.shareDecimals, locale)}</td>
                  <td className="py-1.5 pr-2 text-right tabular">{formatPct(percentOf(shown, total), 3, locale)}</td>
                </>
              )}
              {stare ? null : <td />}
            </tr>
          </tbody>
        </table>
        {rows.length === 0 && <p className="mt-4 text-muted-foreground">{t("Nu este cazul.")}</p>}
        <Signatures left={t("Președinte")} right={t("Secretar")} locale={locale} />
      </DocShell>
    </>
  );
}
