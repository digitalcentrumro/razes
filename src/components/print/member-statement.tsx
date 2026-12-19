import type { Locale } from "@/i18n/config";
import { statusLabel } from "@/i18n/ro";
import { localizeSummary } from "@/i18n/summary";
import type { T } from "@/i18n/translate";
import { formatPct, formatShare, percentOf } from "@/lib/domain/shares";
import { fmtDate, fmtFixed } from "@/lib/format";
import type { getCommoner, getProfile } from "@/server/repo";
import { DocShell, Signatures } from "./doc";

type Member = NonNullable<Awaited<ReturnType<typeof getCommoner>>>;
type Profile = NonNullable<Awaited<ReturnType<typeof getProfile>>>;

/**
 * One member's statement from the register (one A4 document): identity, share or right, history and distributions.
 * Printed alone (/print/membru/[id])
 * or one after the other for many members (/print/extrase).
 */
export function MemberStatement({
  c,
  p,
  t,
  locale,
}: {
  c: Pick<Member, "fullName" | "registryNo" | "address" | "locality" | "status" | "birthDate" | "deathDate" | "units" | "totalUnits"> & {
    history: Pick<Member["history"][number], "entryId" | "effectiveDate" | "summary" | "docType" | "docNumber" | "docDate" | "delta">[];
    allocations: Pick<Member["allocations"][number], "id" | "title" | "kind" | "net" | "amount" | "unit" | "deliveredAt">[];
  };
  p: Profile;
  t: T;
  locale: Locale;
}) {
  const dec = p.shareDecimals;
  const unit = p.shareUnit;
  const egal = p.registerMode === "egalitarian";
  const onTable = c.units > 0;
  return (
    <DocShell
      org={p}
      locale={locale}
      title={t("Extras din registrul membrilor")}
      subtitle={t("privind pe {name}, nr. {n} în registru", { name: c.fullName, n: c.registryNo })}
    >
      <table className="w-full">
        <tbody className="[&_td]:py-1.5 [&_td:first-child]:w-56 [&_td:first-child]:text-muted-foreground">
          <tr>
            <td>{t("Nume și prenume")}</td>
            <td className="font-medium">{c.fullName}</td>
          </tr>
          <tr>
            <td>{t("Domiciliu")}</td>
            <td>{[c.address, c.locality].filter(Boolean).join(", ") || "—"}</td>
          </tr>
          <tr>
            <td>{t("Stare în registru")}</td>
            <td>{t(statusLabel[c.status])}</td>
          </tr>
          {egal && (
            <tr>
              <td>{t("Data nașterii")}</td>
              <td>{c.birthDate ? fmtDate(c.birthDate, locale) : "—"}</td>
            </tr>
          )}
          {egal && c.deathDate && (
            <tr>
              <td>{t("Data decesului")}</td>
              <td>{fmtDate(c.deathDate, locale)}</td>
            </tr>
          )}
          <tr>
            <td>{egal ? t("Dreptul în obște la zi") : t("Cota deținută la zi")}</td>
            <td className="font-semibold">
              {egal
                ? onTable
                  ? t("Drept egal, înscris pe tabelul proprietarilor")
                  : c.status === "minor"
                    ? t("Nu este încă pe tabel (intră la împlinirea vârstei de 18 ani)")
                    : t("Nu mai este pe tabelul proprietarilor")
                : t("{value} {unit} ({pct} din totalul de {total} {unit})", {
                    value: formatShare(c.units, dec, locale),
                    unit,
                    pct: formatPct(percentOf(c.units, c.totalUnits), 4, locale),
                    total: formatShare(c.totalUnits, dec, locale),
                  })}
            </td>
          </tr>
        </tbody>
      </table>
      <h2 className="mt-8 mb-2 text-[14px] font-semibold">{egal ? t("Intrări și ieșiri de pe tabel") : t("Istoricul cotei")}</h2>
      <table className="w-full border-collapse text-[12px]">
        <thead>
          <tr className="border-y border-foreground/60 text-left">
            <th className="py-1.5 pr-2 font-medium">{t("Data")}</th>
            <th className="py-1.5 pr-2 font-medium">{t("Mutația")}</th>
            <th className="py-1.5 pr-2 font-medium">{t("Actul")}</th>
            {!egal && <th className="py-1.5 text-right font-medium">{t("Modificare")}</th>}
          </tr>
        </thead>
        <tbody>
          {c.history.length === 0 && (
            <tr className="border-b border-border">
              <td colSpan={4} className="py-1.5 text-muted-foreground">
                {t("Nicio înscriere.")}
              </td>
            </tr>
          )}
          {[...c.history].reverse().map((h) => (
            <tr key={h.entryId} className="border-b border-border align-top">
              <td className="py-1.5 pr-2 tabular">{fmtDate(h.effectiveDate, locale)}</td>
              <td className="py-1.5 pr-2">{localizeSummary(h.summary, t)}</td>
              <td className="py-1.5 pr-2">
                {h.docType ?? "—"}
                {h.docNumber ? ` ${t("nr.")} ${h.docNumber}` : ""}
                {h.docDate ? ` / ${fmtDate(h.docDate, locale)}` : ""}
              </td>
              {!egal && (
                <td className="py-1.5 text-right tabular">
                  {h.delta > 0 ? "+" : "−"}
                  {formatShare(Math.abs(h.delta), dec, locale)}
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
      {c.allocations.length > 0 && (
        <>
          <h2 className="mt-8 mb-2 text-[14px] font-semibold">{t("Împărțiri")}</h2>
          <table className="w-full text-[12px]">
            <tbody>
              {c.allocations.map((a) => (
                <tr key={a.id} className="border-b border-border">
                  <td className="py-1.5">{a.title}</td>
                  <td className="py-1.5 text-right tabular">
                    {fmtFixed(a.kind === "money" ? a.net : a.amount, a.kind === "money" ? 2 : 1, locale)} {a.unit === "lei" ? t("lei") : a.unit}
                  </td>
                  <td className="w-[44mm] py-1.5 pl-[3mm] text-right whitespace-nowrap">
                    {a.deliveredAt ? t("primit {date}", { date: fmtDate(a.deliveredAt, locale) }) : t("neprimit")}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
      <p className="mt-8 text-xs text-muted-foreground">
        {t(
          "Extrasul reflectă înscrierile din registrul ținut de consiliul de administrație la data generării. Nu ține loc de certificat de moștenitor sau de alt act doveditor.",
        )}
      </p>
      <Signatures locale={locale} left={t("Președinte")} right={t("Întocmit")} />
    </DocShell>
  );
}
