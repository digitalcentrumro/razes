import { notFound } from "next/navigation";
import { DocShell, Signatures } from "@/components/print/doc";
import { getPrintT } from "@/components/print/locale";
import { PrintToolbar } from "@/components/print/toolbar";
import { INTL_LOCALE } from "@/i18n/config";
import { majorityLabel } from "@/i18n/ro";
import { plural } from "@/i18n/translate";
import { formatShare } from "@/lib/domain/shares";
import { fmtDateLong } from "@/lib/format";
import { getAssembly, getProfile } from "@/server/repo";
import { requireOrg } from "@/server/session";

export default async function PrintRoll({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ lang?: string }> }) {
  const { orgId } = await requireOrg();
  const { t, locale } = await getPrintT(searchParams);
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const [a, p] = await Promise.all([getAssembly(orgId, id), getProfile(orgId)]);
  if (!a || !p) notFound();
  const total = a.roll.reduce((s, r) => s + r.sharesUnits, 0);
  const egal = p.registerMode === "egalitarian";
  return (
    <>
      <PrintToolbar title={t("Convocare și listă de prezență")} locale={locale} />
      <DocShell org={p} locale={locale} title={a.title} subtitle={`${fmtDateLong(a.heldAt, locale)}${a.location ? `, ${a.location}` : ""}`}>
        <h2 className="mb-2 text-[14px] font-semibold">{t("Ordinea de zi")}</h2>
        {a.items.length === 0 && <p className="text-muted-foreground">{t("Nu este cazul.")}</p>}
        <ol className="list-decimal space-y-1 pl-5">
          {a.items.map((i) => (
            <li key={i.id}>
              {i.title} <span className="text-muted-foreground">({t(majorityLabel[i.majority]).toLocaleLowerCase(INTL_LOCALE[locale])})</span>
            </li>
          ))}
        </ol>
        <p className="mt-4 text-muted-foreground">
          {a.quorumBasis === "shares"
            ? t("Cvorum necesar: {pct} % din totalul cotelor.", { pct: a.quorumPct })
            : t("Cvorum necesar: {pct} % din numărul membrilor cu drept de vot.", { pct: a.quorumPct })}{" "}
          {a.votingMode === "weighted" ? t("Vot proporțional cu cotele.") : t("Vot egal, un membru – un vot.")}
        </p>
        <h2 className="mt-8 mb-2 text-[14px] font-semibold">
          {egal
            ? t("Lista de prezență ({members} de pe tabelul proprietarilor)", {
                members: plural(locale, a.roll.length, "1 membru", "{n} membri", "{n} de membri"),
              })
            : t("Lista de prezență ({members}, {shares} {unit})", {
                members: plural(locale, a.roll.length, "1 membru", "{n} membri", "{n} de membri"),
                shares: formatShare(total, p.shareDecimals, locale),
                unit: p.shareUnit,
              })}
        </h2>
        <table className="w-full border-collapse text-[11.5px]">
          <thead>
            <tr className="border-y border-foreground/60 text-left">
              {/* Millimetres, not rem: print uses an 11px root and the signature space must stay usable. */}
              <th className="w-[10mm] py-1.5 pr-2 text-right font-medium">{t("Nr.")}</th>
              <th className="py-1.5 pr-2 font-medium">{t("Nume și prenume")}</th>
              <th className="py-1.5 pr-2 font-medium">{t("Localitate")}</th>
              {!egal && <th className="w-[20mm] py-1.5 pr-2 text-right font-medium">{t("Cotă")}</th>}
              <th className="w-[34mm] py-1.5 pr-2 pl-[3mm] font-medium">{t("Mandatar")}</th>
              <th className="w-[40mm] py-1.5 pl-[3mm] font-medium">{t("Semnătura")}</th>
            </tr>
          </thead>
          <tbody>
            {a.roll.map((r) => (
              <tr key={r.id} className="h-[9mm] border-b border-border">
                <td className="pr-2 text-right tabular">{r.registryNo}</td>
                <td className="pr-2">{r.fullName}</td>
                <td className="pr-2">{r.locality ?? ""}</td>
                {!egal && <td className="pr-2 text-right tabular">{formatShare(r.sharesUnits, p.shareDecimals, locale)}</td>}
                <td className="pr-2 pl-[3mm]">{r.presence === "proxy" ? (r.proxyName ?? "") : ""}</td>
                <td />
              </tr>
            ))}
          </tbody>
        </table>
        <Signatures locale={locale} left={t("Președintele consiliului de administrație")} right={t("Secretar")} />
      </DocShell>
    </>
  );
}
