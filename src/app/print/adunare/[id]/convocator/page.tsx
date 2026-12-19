import { notFound } from "next/navigation";
import { ConvocationText } from "@/components/print/convocation-text";
import { DocShell, huArticle } from "@/components/print/doc";
import { getPrintT } from "@/components/print/locale";
import { PrintToolbar } from "@/components/print/toolbar";
import { fmtDateLong, todayIso } from "@/lib/format";
import { currentPresident } from "@/server/governance";
import { getAssembly, getProfile } from "@/server/repo";
import { requireOrg } from "@/server/session";

/** Public notice to post at the town hall / church / shop, plus a blank proxy form on page 2. */
export default async function PrintConvocator({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ lang?: string }> }) {
  const { orgId } = await requireOrg();
  const { t, locale } = await getPrintT(searchParams);
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const [a, p, president] = await Promise.all([getAssembly(orgId, id), getProfile(orgId), currentPresident(orgId, todayIso())]);
  if (!a || !p) notFound();
  const extra = a.kind === "extraordinary";
  const date = fmtDateLong(a.heldAt, locale);
  // Article helpers only appear in the Hungarian sentences ({Art}/{art}); Romanian ignores them.
  const org = { org: p.legalName, Art: huArticle(p.legalName, true), art: huArticle(p.legalName) };
  const egal = p.registerMode === "egalitarian";
  return (
    <>
      <PrintToolbar title={t("Convocator (afiș) și model de procură")} locale={locale} />
      <DocShell
        org={p}
        locale={locale}
        title={t("Convocator")}
        subtitle={extra ? t("Adunarea generală extraordinară a membrilor") : t("Adunarea generală ordinară a membrilor")}
      >
        <div className="space-y-4 text-[14px] leading-relaxed">
          <ConvocationText a={a} p={p} t={t} locale={locale} />
          <p className="pt-6">{t("Data afișării: ______________")}</p>
          <p className="pt-2">
            {president
              ? t("Președintele consiliului de administrație, {name}", { name: president })
              : t("Președintele consiliului de administrație, ______________________")}
          </p>
        </div>
        <div className="mt-16 break-before-page border-t border-dashed border-input pt-10 print:mt-0 print:border-0 print:pt-0">
          <h2 className="text-center font-heading text-[18px] font-semibold">{t("Procură")}</h2>
          <div className="mt-6 space-y-4 text-[14px] leading-loose">
            <p>
              {egal
                ? t(
                    "Subsemnatul/a ________________________________, membru al {org}, înscris pe tabelul proprietarilor la nr. ______, domiciliat în ______________________________,",
                    org,
                  )
                : t(
                    "Subsemnatul/a ________________________________, membru al {org}, înscris în registru la nr. ______, deținând ______ {unit}, domiciliat în ______________________________,",
                    { ...org, unit: p.shareUnit },
                  )}
            </p>
            <p>
              {t(
                "împuternicesc pe ________________________________, identificat cu ______________________, să mă reprezinte și să voteze în numele meu la {assembly} din {date}, inclusiv la o eventuală reconvocare, pentru toate punctele de pe ordinea de zi.",
                // "Adunarea generală…" reads "la adunarea generală…"; an acronym ("AGA 2027") keeps its capitals.
                { assembly: /^.\p{Ll}/u.test(a.title) ? a.title.charAt(0).toLowerCase() + a.title.slice(1) : a.title, title: a.title, date },
              )}
            </p>
            <p className="pt-6">{t("Data: ______________ Semnătura: ______________________")}</p>
          </div>
        </div>
      </DocShell>
    </>
  );
}
