import { PrinterIcon } from "@phosphor-icons/react/dist/ssr";
import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/app/page-header";
import { Decision } from "@/components/governance/decisions";
import { Button } from "@/components/ui/button";
import { getT } from "@/i18n/server";
import { plural } from "@/i18n/translate";
import { isOverdue } from "@/lib/domain/governance";
import { fmtDateLong, todayIso } from "@/lib/format";
import { cn } from "@/lib/utils";
import { canWrite } from "@/server/actions/_run";
import { listDecisions } from "@/server/governance";
import { requireOrg } from "@/server/session";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t("Urmărirea hotărârilor") };
}

export default async function DecisionsPage({ searchParams }: { searchParams: Promise<{ toate?: string }> }) {
  const { orgId, role } = await requireOrg();
  const { t, locale } = await getT();
  const today = todayIso();
  const [groups, sp] = await Promise.all([listDecisions(orgId), searchParams]);
  const all = sp.toate === "1";
  const decisions = groups.flatMap((g) => g.decisions);
  const open = decisions.filter((d) => d.status !== "done").length;
  const overdue = decisions.filter((d) => isOverdue(d, today)).length;
  const shown = groups.map((g) => ({ ...g, decisions: g.decisions.filter((d) => all || d.status !== "done") })).filter((g) => g.decisions.length > 0);
  const tab = (on: boolean) =>
    cn("rounded-md px-3 py-1.5 text-base font-medium", on ? "bg-secondary text-foreground" : "text-muted-foreground hover:text-foreground");
  return (
    <>
      <div className="mb-5 text-base text-muted-foreground mobile:mb-3 mobile:text-xs">
        <Link href="/app/adunari" className="hover:text-foreground">
          {t("Adunări generale")}
        </Link>{" "}
        / {t("Urmărirea hotărârilor")}
      </div>
      <PageHeader
        title={t("Urmărirea hotărârilor")}
        description={t(
          "Hotărârile adoptate de adunările încheiate și cât s-a făcut din fiecare. La adunarea următoare, tipăriți stadiul lor pentru punctul „Informare privind stadiul hotărârilor anterioare”.",
        )}
        actions={
          decisions.length > 0 ? (
            <Button variant="outline" render={<Link href="/print/hotarari" target="_blank" />}>
              <PrinterIcon /> {t("Tipărește stadiul hotărârilor")}
            </Button>
          ) : undefined
        }
      />
      {decisions.length === 0 ? (
        <div className="rounded-lg border border-dashed border-input px-10 py-14 text-center">
          <h2 className="text-lg font-semibold">{t("Nicio hotărâre de urmărit încă")}</h2>
          <p className="mx-auto mt-1.5 max-w-lg text-muted-foreground">
            {t("După ce încheiați o adunare generală, hotărârile adoptate apar aici, ca să notați cine le aplică, până când și cât s-a făcut.")}
          </p>
        </div>
      ) : (
        <>
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <p className="text-muted-foreground">
              {plural(locale, decisions.length, "1 hotărâre adoptată", "{n} hotărâri adoptate", "{n} de hotărâri adoptate")} ·{" "}
              {plural(locale, open, "1 nefinalizată", "{n} nefinalizate", "{n} de nefinalizate")}
              {overdue > 0 && (
                <span className="font-medium text-destructive">
                  {" "}
                  · {plural(locale, overdue, "1 cu termen depășit", "{n} cu termen depășit", "{n} cu termen depășit")}
                </span>
              )}
            </p>
            <nav className="flex gap-1" aria-label={t("Filtru")}>
              <Link href="/app/adunari/hotarari" className={tab(!all)} aria-current={!all ? "page" : undefined}>
                {t("Nefinalizate")}
              </Link>
              <Link href="/app/adunari/hotarari?toate=1" className={tab(all)} aria-current={all ? "page" : undefined}>
                {t("Toate")}
              </Link>
            </nav>
          </div>
          {shown.length === 0 ? (
            <p className="rounded-lg border border-dashed border-input px-5 py-8 text-center text-muted-foreground">
              {t("Toate hotărârile sunt îndeplinite.")}{" "}
              <Link href="/app/adunari/hotarari?toate=1" className="underline underline-offset-2">
                {t("Vezi toate")}
              </Link>
            </p>
          ) : (
            <div className="space-y-6">
              {shown.map((g) => (
                <section key={g.assembly.id} className="@container">
                  <h2 className="mb-2 flex flex-wrap items-baseline justify-between gap-2 text-section font-semibold">
                    <Link href={`/app/adunari/${g.assembly.id}`} className="hover:underline">
                      {g.assembly.title}
                    </Link>
                    <span className="text-base font-normal text-muted-foreground">{fmtDateLong(g.assembly.heldAt, locale)}</span>
                  </h2>
                  <ul className="divide-y divide-border rounded-lg border border-border">
                    {g.decisions.map((d) => (
                      <Decision key={d.id} d={{ ...d, overdue: isOverdue(d, today) }} canEdit={canWrite(role)} />
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          )}
        </>
      )}
    </>
  );
}
