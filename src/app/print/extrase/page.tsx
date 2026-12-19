import { getPrintT } from "@/components/print/locale";
import { MemberStatement } from "@/components/print/member-statement";
import { PrintToolbar } from "@/components/print/toolbar";
import { statusLabel } from "@/i18n/ro";
import { getCommonersDetailed, getProfile, listCommoners } from "@/server/repo";
import { requireOrg } from "@/server/session";

const STATES = Object.keys(statusLabel);
/** One print job stays printable in a browser; larger registers are printed in ranges of numbers (?de=&pana=). */
const MAX = 1000;

/**
 * Every member's statement, one per page (e.g. to hand out at the assembly). By default the
 * members who hold a share or are on the table; `?stare=` picks a status, `?de=&pana=` a range of register numbers.
 */
export default async function PrintStatements({ searchParams }: { searchParams: Promise<{ lang?: string; stare?: string; de?: string; pana?: string }> }) {
  const { orgId } = await requireOrg();
  const sp = await searchParams;
  const { t, locale } = await getPrintT(Promise.resolve(sp));
  const p = await getProfile(orgId);
  if (!p) return null;
  const stare = sp.stare && STATES.includes(sp.stare) ? sp.stare : null;
  const from = /^\d{1,7}$/.test(sp.de ?? "") ? Number(sp.de) : null;
  const to = /^\d{1,7}$/.test(sp.pana ?? "") ? Number(sp.pana) : null;
  const all = await listCommoners(orgId);
  const chosen = all
    .filter((c) => (stare ? c.status === stare : c.units > 0))
    .filter((c) => (from === null || c.registryNo >= from) && (to === null || c.registryNo <= to))
    .slice(0, MAX);
  const ids = chosen.map((c) => c.id);
  const members = await getCommonersDetailed(orgId, ids);
  return (
    <>
      <PrintToolbar title={t("Extrase din registru, în lot ({n})", { n: members.length })} locale={locale} />
      {members.length === 0 && <p className="mx-auto max-w-[800px] px-8 text-muted-foreground">{t("Nu este cazul.")}</p>}
      {members.map((c, i) => (
        // Each statement starts on a new sheet.
        <div key={c.id} className={i > 0 ? "mt-6 print:mt-0 print:break-before-page" : undefined}>
          <MemberStatement c={c} p={p} t={t} locale={locale} />
        </div>
      ))}
    </>
  );
}
