import { notFound } from "next/navigation";
import { DocShell, Signatures } from "@/components/print/doc";
import { getPrintT } from "@/components/print/locale";
import { PrintToolbar } from "@/components/print/toolbar";
import { plural } from "@/i18n/translate";
import { fmtFixed } from "@/lib/format";
import { getDistribution, getProfile } from "@/server/repo";
import { requireOrg } from "@/server/session";

export default async function PrintDistribution({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ lang?: string }> }) {
  const { orgId } = await requireOrg();
  const { t, locale } = await getPrintT(searchParams);
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const [d, p] = await Promise.all([getDistribution(orgId, id), getProfile(orgId)]);
  if (!d || !p) notFound();
  const money = d.kind === "money";
  const digits = money ? 2 : 1;
  const unit = d.unit === "lei" ? t("lei") : d.unit;
  const f = (v: number | string, n: number) => fmtFixed(v, n, locale);
  const sum = (k: "amount" | "tax" | "net") => d.rows.reduce((a, r) => a + Number(r[k]), 0);
  const subtitle = [
    `${f(d.totalAmount, digits)} ${unit}, ${d.basis === "shares" ? t("proporțional cu cotele") : p.registerMode === "egalitarian" ? t("în părți egale, pentru fiecare membru de pe tabel") : t("în părți egale")}${
      d.capPerMember ? `, ${t("maximum {value} {unit} de membru", { value: f(d.capPerMember, digits), unit })}` : ""
    }`,
    d.decidedBy,
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <>
      <PrintToolbar title={t("Tabel nominal de împărțire")} locale={locale} />
      <DocShell org={p} locale={locale} title={t("Tabel nominal: {title}", { title: d.title })} subtitle={subtitle}>
        <table className="w-full border-collapse text-[11.5px]">
          <thead>
            <tr className="border-y border-foreground/60 text-left">
              {/* Millimetres, not rem: print uses an 11px root and the signature space must stay usable. */}
              <th className="w-[10mm] py-1.5 pr-2 text-right font-medium">{t("Nr.")}</th>
              <th className="py-1.5 pr-2 font-medium">{t("Nume și prenume")}</th>
              <th className="py-1.5 pr-2 font-medium">{t("Localitate")}</th>
              <th className="w-[22mm] py-1.5 pr-2 text-right font-medium">{money ? t("Brut (lei)") : "m³"}</th>
              {money && <th className="w-[20mm] py-1.5 pr-2 text-right font-medium">{t("Impozit ({unit})", { unit: t("lei") })}</th>}
              {money && <th className="w-[22mm] py-1.5 pr-2 text-right font-medium">{t("Net (lei)")}</th>}
              <th className="w-[40mm] py-1.5 pl-[3mm] font-medium">{t("Semnătura")}</th>
            </tr>
          </thead>
          <tbody>
            {d.rows.map((r) => (
              <tr key={r.id} className="h-[9mm] border-b border-border">
                <td className="pr-2 text-right tabular">{r.registryNo}</td>
                <td className="pr-2">{r.fullName}</td>
                <td className="pr-2">{r.locality ?? ""}</td>
                <td className="pr-2 text-right tabular">{f(r.amount, digits)}</td>
                {money && <td className="pr-2 text-right tabular">{f(r.tax, 2)}</td>}
                {money && <td className="pr-2 text-right tabular">{f(r.net, 2)}</td>}
                <td />
              </tr>
            ))}
            <tr className="border-t border-foreground/60 font-semibold">
              <td />
              <td className="py-1.5">{plural(locale, d.rows.length, "Total (1 beneficiar)", "Total ({n} beneficiari)", "Total ({n} de beneficiari)")}</td>
              <td />
              <td className="pr-2 text-right tabular">{f(sum("amount"), digits)}</td>
              {money && <td className="pr-2 text-right tabular">{f(sum("tax"), 2)}</td>}
              {money && <td className="pr-2 text-right tabular">{f(sum("net"), 2)}</td>}
              <td />
            </tr>
          </tbody>
        </table>
        <Signatures locale={locale} left={t("Președinte")} right={money ? t("Casier / contabil") : t("Gestionar")} />
      </DocShell>
    </>
  );
}
