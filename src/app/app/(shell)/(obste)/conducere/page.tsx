import { WarningIcon } from "@phosphor-icons/react/dist/ssr";
import type { Metadata } from "next";
import { PageHeader } from "@/components/app/page-header";
import { MandateActions, MandateBadge, MandateDialog, type MandateRow } from "@/components/governance/mandates";
import { mandateRoleText } from "@/i18n/ro";
import { getT } from "@/i18n/server";
import { daysLeft, isCurrent, mandateState, needsAttention } from "@/lib/domain/governance";
import { fmtDate, todayIso } from "@/lib/format";
import { canWrite } from "@/server/actions/_run";
import { listMandates } from "@/server/governance";
import { listCommoners } from "@/server/repo";
import { requireOrg } from "@/server/session";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t("Conducerea obștii") };
}

export default async function LeadershipPage({ searchParams }: { searchParams: Promise<{ nou?: string }> }) {
  const { orgId, role } = await requireOrg();
  const { t, locale } = await getT();
  const today = todayIso();
  const [mandates, members, sp] = await Promise.all([listMandates(orgId), listCommoners(orgId), searchParams]);
  const rows: MandateRow[] = mandates.map((m) => ({ ...m, state: mandateState(m, today), daysLeft: daysLeft(m, today) }));
  const attention = needsAttention(rows, today);
  const attentionIds = new Set(attention.map((m) => m.id));
  // In office, about to start, or expired with nobody elected after them yet; the rest is history.
  const current = rows.filter((m) => isCurrent(m.state) || m.state === "future" || attentionIds.has(m.id));
  const history = rows.filter((m) => !current.includes(m)).sort((a, b) => (b.endedOn ?? b.endDate ?? "").localeCompare(a.endedOn ?? a.endDate ?? ""));
  const options = members.filter((m) => m.status !== "deceased").map((m) => ({ id: m.id, name: m.fullName, registryNo: m.registryNo }));
  const write = canWrite(role);
  const table = (list: MandateRow[]) => (
    <div className="overflow-x-auto rounded-lg border border-border">
      <table className="w-full min-w-[46rem] text-left">
        <thead className="border-b border-border bg-sidebar text-base text-muted-foreground">
          <tr>
            <th className="px-4 py-2.5 font-medium">{t("Funcția")}</th>
            <th className="px-4 py-2.5 font-medium">{t("Persoana")}</th>
            <th className="px-4 py-2.5 font-medium">{t("Mandatul")}</th>
            <th className="px-4 py-2.5 font-medium">{t("Stare")}</th>
            {write && <th className="w-12 px-2 py-2.5" aria-label={t("Acțiuni")} />}
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {list.map((m) => (
            <tr key={m.id} className="align-top">
              <td className="px-4 py-3 font-medium">{mandateRoleText(t, m)}</td>
              <td className="px-4 py-3">
                <div>{m.personName}</div>
                {m.registryNo !== null && <div className="text-xs text-muted-foreground">{t("membru, nr. {n}", { n: m.registryNo })}</div>}
              </td>
              <td className="px-4 py-3 tabular">
                <div>
                  {fmtDate(m.startDate, locale)} – {m.endDate ? fmtDate(m.endDate, locale) : t("fără termen")}
                </div>
                {m.electedBy && <div className="text-xs text-muted-foreground">{m.electedBy}</div>}
                {m.endReason && <div className="text-xs text-muted-foreground">{m.endReason}</div>}
              </td>
              <td className="px-4 py-3">
                <MandateBadge m={m} replaced={m.state === "expired" && !attentionIds.has(m.id)} />
              </td>
              {write && (
                <td className="px-2 py-2">
                  <MandateActions m={m} members={options} />
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
  // On a phone: one card per mandate, the state visible without scrolling sideways.
  const cards = (list: MandateRow[]) => (
    <ul className="divide-y divide-border rounded-lg border border-border">
      {list.map((m) => (
        <li key={m.id} className="flex items-start gap-2 px-4 py-3">
          <div className="min-w-0 flex-1 space-y-1">
            <div className="text-xs font-medium text-muted-foreground">{mandateRoleText(t, m)}</div>
            <div className="font-medium wrap-anywhere">{m.personName}</div>
            <div className="text-base tabular text-muted-foreground">
              {fmtDate(m.startDate, locale)} – {m.endDate ? fmtDate(m.endDate, locale) : t("fără termen")}
            </div>
            {(m.electedBy || m.endReason) && (
              <div className="text-xs text-muted-foreground wrap-anywhere">{[m.electedBy, m.endReason].filter(Boolean).join(" · ")}</div>
            )}
            <MandateBadge m={m} replaced={m.state === "expired" && !attentionIds.has(m.id)} />
          </div>
          {write && <MandateActions m={m} members={options} />}
        </li>
      ))}
    </ul>
  );
  const view = (list: MandateRow[]) => (
    <>
      <div className="mobile:hidden">{table(list)}</div>
      <div className="hidden mobile:block">{cards(list)}</div>
    </>
  );
  return (
    <>
      <PageHeader
        title={t("Conducerea obștii")}
        description={t(
          "Cine conduce obștea și până când: președintele, consiliul de administrație, cenzorii. Răzeș vă anunță cu două luni înainte să expire un mandat, ca alegerile să intre la timp pe ordinea de zi.",
        )}
        actions={write ? <MandateDialog members={options} defaultOpen={sp.nou === "1"} /> : undefined}
      />
      {attention.length > 0 && (
        <div role="status" className="mb-6 flex gap-3 rounded-lg border border-warning/40 bg-warning-soft px-4 py-3">
          <WarningIcon className="mt-0.5 size-5 shrink-0 text-[oklch(0.48_0.11_65)]" />
          <div>
            <div className="font-medium">
              {attention.some((m) => m.state === "expired") ? t("Există mandate expirate") : t("Se apropie sfârșitul unor mandate")}
            </div>
            <p className="text-base text-muted-foreground">
              {t(
                "Puneți alegerile pe ordinea de zi a următoarei adunări generale. O adunare convocată de un președinte cu mandatul expirat poate fi contestată.",
              )}
            </p>
          </div>
        </div>
      )}
      {rows.length === 0 ? (
        <div className="rounded-lg border border-dashed border-input px-10 py-14 text-center">
          <h2 className="text-lg font-semibold">{t("Nicio funcție trecută încă")}</h2>
          <p className="mx-auto mt-1.5 max-w-lg text-muted-foreground">
            {t(
              "Treceți președintele, membrii consiliului și cenzorii, cu data alegerii și sfârșitul mandatului din statut. Numele președintelui apare apoi singur pe convocator.",
            )}
          </p>
        </div>
      ) : (
        <div className="space-y-8">
          <section>
            <h2 className="mb-3 text-section font-semibold">{t("În funcție")}</h2>
            {current.length ? view(current) : <p className="text-muted-foreground">{t("Nimeni în funcție acum.")}</p>}
          </section>
          {history.length > 0 && (
            <section>
              <h2 className="mb-3 text-section font-semibold">{t("Istoricul conducerii")}</h2>
              {view(history)}
            </section>
          )}
        </div>
      )}
    </>
  );
}
