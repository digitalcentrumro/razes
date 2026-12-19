import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DocShell, Signatures } from "@/components/print/doc";
import { getPrintT } from "@/components/print/locale";
import { PrintToolbar } from "@/components/print/toolbar";
import { followStatusLabel } from "@/i18n/ro";
import { getT } from "@/i18n/server";
import { isOverdue } from "@/lib/domain/governance";
import { fmtDate, fmtDateLong, todayIso } from "@/lib/format";
import { listDecisions } from "@/server/governance";
import { getProfile } from "@/server/repo";
import { requireOrg } from "@/server/session";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t("Stadiul hotărârilor"), robots: { index: false } };
}

/**
 * A4 report for the next general assembly ("Informare privind stadiul hotărârilor adunărilor anterioare"): every decision
 * adopted by a closed assembly, with its status, who carries it out, the deadline and the note.
 */
export default async function PrintDecisions({ searchParams }: { searchParams: Promise<{ lang?: string }> }) {
  const { orgId } = await requireOrg();
  const { t, locale } = await getPrintT(searchParams);
  const [p, groups] = await Promise.all([getProfile(orgId), listDecisions(orgId)]);
  if (!p) notFound();
  const today = todayIso();
  const title = t("Stadiul hotărârilor adunării generale");
  return (
    <>
      <PrintToolbar title={title} locale={locale} />
      <DocShell org={p} locale={locale} title={title} subtitle={t("Situația la {date}", { date: fmtDateLong(today, locale) })}>
        {groups.length === 0 && <p>{t("Nu există hotărâri adoptate de adunări încheiate.")}</p>}
        {groups.map((g) => (
          <section key={g.assembly.id} className="mb-6 break-inside-avoid-page">
            <h2 className="mb-2 text-[14px] font-semibold">
              {g.assembly.title} · {fmtDateLong(g.assembly.heldAt, locale)}
            </h2>
            <table className="w-full border-collapse text-[12px]">
              <thead>
                <tr className="border-b border-foreground/60 text-left">
                  <th className="w-8 py-1.5 pr-2 font-semibold">{t("Nr.")}</th>
                  <th className="py-1.5 pr-2 font-semibold">{t("Hotărârea")}</th>
                  <th className="w-28 py-1.5 pr-2 font-semibold">{t("Stadiu")}</th>
                  <th className="w-36 py-1.5 font-semibold">{t("Răspunde · termen")}</th>
                </tr>
              </thead>
              <tbody>
                {g.decisions.map((d) => (
                  <tr key={d.id} className="break-inside-avoid border-b border-foreground/20 align-top">
                    <td className="py-1.5 pr-2 tabular">{d.position}.</td>
                    <td className="py-1.5 pr-2">
                      {d.title}
                      {d.note && <div className="mt-0.5 text-muted-foreground">{d.note}</div>}
                    </td>
                    <td className="py-1.5 pr-2">
                      {t(followStatusLabel[d.status])}
                      {isOverdue(d, today) && <div className="font-semibold">{t("termen depășit")}</div>}
                    </td>
                    <td className="py-1.5">
                      {d.owner ?? "—"}
                      {d.due && <div>{fmtDate(d.due, locale)}</div>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        ))}
        <Signatures locale={locale} left={t("Președintele consiliului de administrație")} right={t("Cenzor")} />
      </DocShell>
    </>
  );
}
