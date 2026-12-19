import { notFound } from "next/navigation";
import { ConvocationText } from "@/components/print/convocation-text";
import { DocShell } from "@/components/print/doc";
import { getPrintT } from "@/components/print/locale";
import { PrintToolbar } from "@/components/print/toolbar";
import { formatShare } from "@/lib/domain/shares";
import { todayIso } from "@/lib/format";
import { currentPresident } from "@/server/governance";
import { getAssembly, getProfile } from "@/server/repo";
import { requireOrg } from "@/server/session";

/**
 * One convocation letter per member on the attendance list, for convocation by post: the member's name and address,
 * what they hold, then the same text as the public notice. One sheet per member (fits a window envelope folded in three).
 */
export default async function PrintLetters({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ lang?: string }> }) {
  const { orgId } = await requireOrg();
  const { t, locale } = await getPrintT(searchParams);
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const [a, p, president] = await Promise.all([getAssembly(orgId, id), getProfile(orgId), currentPresident(orgId, todayIso())]);
  if (!a || !p) notFound();
  const egal = p.registerMode === "egalitarian";
  const extra = a.kind === "extraordinary";
  return (
    <>
      <PrintToolbar title={t("Scrisori de convocare ({n})", { n: a.roll.length })} locale={locale} />
      {a.roll.length === 0 && <p className="mx-auto max-w-[800px] px-8 text-muted-foreground">{t("Nu este cazul.")}</p>}
      {a.roll.map((r, i) => (
        <div key={r.id} className={i > 0 ? "mt-6 print:mt-0 print:break-before-page" : undefined}>
          <DocShell
            org={p}
            locale={locale}
            title={t("Convocare")}
            subtitle={extra ? t("Adunarea generală extraordinară a membrilor") : t("Adunarea generală ordinară a membrilor")}
          >
            <div className="mb-8 ml-auto w-[19rem] text-[14px] leading-snug">
              <div className="text-xs text-muted-foreground">{t("Către")}</div>
              <div className="font-semibold">{r.fullName}</div>
              {r.address && <div>{r.address}</div>}
              {r.locality && <div>{r.locality}</div>}
            </div>
            <p className="mb-4 text-[14px]">
              {egal
                ? t("Sunteți înscris pe tabelul proprietarilor la nr. {n}.", { n: r.registryNo })
                : t("Sunteți înscris în registrul membrilor la nr. {n}, cu {value} {unit}.", {
                    n: r.registryNo,
                    value: formatShare(r.sharesUnits, p.shareDecimals, locale),
                    unit: p.shareUnit,
                  })}
            </p>
            <div className="space-y-4 text-[14px] leading-relaxed">
              <ConvocationText a={a} p={p} t={t} locale={locale} />
              <p className="pt-6">
                {president
                  ? t("Președintele consiliului de administrație, {name}", { name: president })
                  : t("Președintele consiliului de administrație, ______________________")}
              </p>
            </div>
          </DocShell>
        </div>
      ))}
    </>
  );
}
