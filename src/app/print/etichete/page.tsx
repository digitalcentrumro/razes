import { getPrintT } from "@/components/print/locale";
import { PrintToolbar } from "@/components/print/toolbar";
import { statusLabel } from "@/i18n/ro";
import { plural } from "@/i18n/translate";
import { getAssembly, listCommoners } from "@/server/repo";
import { requireOrg } from "@/server/session";

const STATES = Object.keys(statusLabel);
const PER_SHEET = 24;

/**
 * Address labels for envelopes: A4 sheets of 3 × 8 self-adhesive labels of 70 × 37 mm, the most common kind. The members
 * on an assembly's attendance list (?adunare=) or, without it, the members with a share or on the table (?stare= to pick
 * a status). The page prints without margins or page numbers, so the labels line up with the sheet.
 */
export default async function PrintLabels({ searchParams }: { searchParams: Promise<{ lang?: string; adunare?: string; stare?: string }> }) {
  const { orgId } = await requireOrg();
  const sp = await searchParams;
  const { t, locale } = await getPrintT(Promise.resolve(sp));
  const assembly = sp.adunare && /^[0-9a-f-]{36}$/.test(sp.adunare) ? await getAssembly(orgId, sp.adunare) : null;
  const stare = sp.stare && STATES.includes(sp.stare) ? sp.stare : null;
  const people = assembly
    ? assembly.roll.map((r) => ({ id: r.id, fullName: r.fullName, address: r.address, locality: r.locality }))
    : (await listCommoners(orgId)).filter((c) => (stare ? c.status === stare : c.units > 0));
  const sheets: (typeof people)[] = [];
  for (let i = 0; i < people.length; i += PER_SHEET) sheets.push(people.slice(i, i + PER_SHEET));
  const noAddress = people.filter((x) => !x.address?.trim() && !x.locality?.trim()).length;
  return (
    <>
      <style>{"@media print { @page { size: A4; margin: 0; @bottom-right { content: none; } } }"}</style>
      <PrintToolbar title={t("Etichete pentru plicuri ({n})", { n: people.length })} locale={locale} />
      <p className="no-print mx-auto mb-4 max-w-[210mm] px-2 text-base text-muted-foreground print:hidden">
        {t("Coli A4 cu 24 de etichete autoadezive de 70 × 37 mm (3 coloane, 8 rânduri). La tipărire alegeți „Margini: niciuna” și scara 100 %.")}
        {noAddress > 0 &&
          ` ${plural(
            locale,
            noAddress,
            "Un membru nu are nici adresă, nici localitate: eticheta lui are doar numele.",
            "{n} membri nu au nici adresă, nici localitate: etichetele lor au doar numele.",
            "{n} de membri nu au nici adresă, nici localitate: etichetele lor au doar numele.",
          )}`}
      </p>
      {sheets.map((sheet, si) => (
        <div
          // biome-ignore lint/suspicious/noArrayIndexKey: sheets are positional
          key={si}
          lang={locale}
          className="mx-auto mb-6 grid h-[297mm] w-[210mm] grid-cols-3 grid-rows-[repeat(8,37.125mm)] bg-white print:mb-0 print:break-after-page"
        >
          {sheet.map((x) => (
            <div key={x.id} className="flex flex-col justify-center overflow-hidden px-[6mm] py-[3mm] text-[11pt] leading-snug">
              <div className="font-semibold">{x.fullName}</div>
              {x.address && <div className="truncate">{x.address}</div>}
              {x.locality && <div className="truncate">{x.locality}</div>}
            </div>
          ))}
        </div>
      ))}
      {people.length === 0 && <p className="mx-auto max-w-[210mm] px-2 text-muted-foreground">{t("Nu este cazul.")}</p>}
    </>
  );
}
