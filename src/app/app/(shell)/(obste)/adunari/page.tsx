import { ListChecksIcon } from "@phosphor-icons/react/dist/ssr";
import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/app/page-header";
import { NewAssemblyButton } from "@/components/assemblies/new-assembly";
import { Tape } from "@/components/tape";
import { Button } from "@/components/ui/button";
import { assemblyStatusLabel } from "@/i18n/ro";
import { getT } from "@/i18n/server";
import { plural } from "@/i18n/translate";
import { fmtDateLong } from "@/lib/format";
import { cn } from "@/lib/utils";
import { openDecisionCount } from "@/server/governance";
import { getProfile, listAssemblies } from "@/server/repo";
import { requireOrg } from "@/server/session";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t("Adunări generale") };
}

export default async function AssembliesPage({ searchParams }: { searchParams: Promise<{ nou?: string }> }) {
  const { orgId } = await requireOrg();
  const { t, locale } = await getT();
  const [rows, profile, sp, openDecisions] = await Promise.all([listAssemblies(orgId), getProfile(orgId), searchParams, openDecisionCount(orgId)]);
  const hasClosed = rows.some((a) => a.status === "closed");
  const egal = profile?.registerMode === "egalitarian";
  return (
    <>
      <PageHeader
        title={t("Adunări generale")}
        description={
          egal
            ? t(
                "Lista de prezență se îngheață la convocare, cu membrii de pe tabelul proprietarilor din acel moment. Fiecare membru are un vot; cvorumul se numără pe persoane.",
              )
            : t("Lista de prezență se îngheață la convocare, cu cotele din acel moment. Cvorumul și voturile se calculează după regulile din statut.")
        }
        actions={
          <>
            {hasClosed && (
              <Button variant="outline" render={<Link href="/app/adunari/hotarari" />}>
                <ListChecksIcon />{" "}
                {openDecisions
                  ? plural(locale, openDecisions, "Hotărâri: 1 nefinalizată", "Hotărâri: {n} nefinalizate", "Hotărâri: {n} de nefinalizate")
                  : t("Urmărirea hotărârilor")}
              </Button>
            )}
            <NewAssemblyButton defaultOpen={sp.nou === "1"} quorumPct={profile?.quorumPct ?? 51} egalitarian={egal} openDecisions={openDecisions} />
          </>
        }
      />
      {rows.length === 0 ? (
        <div className="rounded-lg border border-dashed border-input px-10 py-14 text-center">
          <h2 className="text-lg font-semibold">{t("Nicio adunare încă")}</h2>
          <p className="mx-auto mt-1.5 max-w-md text-muted-foreground">
            {t("Convoacă adunarea generală: Răzeș face lista de prezență din registru, calculează cvorumul pe loc și scrie procesul-verbal.")}
          </p>
        </div>
      ) : (
        <ul className="divide-y divide-border rounded-lg border border-border">
          {rows.map((a) => {
            const pct = a.rollCount ? (a.presentCount / a.rollCount) * 100 : 0;
            return (
              <li key={a.id}>
                <Link
                  href={`/app/adunari/${a.id}`}
                  className="grid grid-cols-[1fr_auto] items-center gap-4 @min-[54rem]:grid-cols-[1fr_9rem_20rem] @max-[54rem]:[&>:last-child]:col-span-full px-5 py-4 transition-colors hover:bg-accent/50 mobile:gap-3 mobile:px-4 mobile:py-3.5"
                >
                  <div>
                    <div className="font-medium">{a.title}</div>
                    <div className="text-base text-muted-foreground">
                      {fmtDateLong(a.heldAt, locale)} · {a.kind === "extraordinary" ? t("extraordinară") : t("ordinară")} ·{" "}
                      {a.call === "second" ? t("a doua convocare") : t("prima convocare")}
                    </div>
                  </div>
                  <span
                    className={cn(
                      "w-fit rounded-full px-2 py-0.5 text-xs font-medium",
                      a.status === "closed"
                        ? "bg-muted text-muted-foreground"
                        : a.status === "open"
                          ? "bg-brand-soft text-brand"
                          : "bg-warning-soft text-[oklch(0.48_0.11_65)]",
                    )}
                  >
                    {t(assemblyStatusLabel[a.status])}
                  </span>
                  <div>
                    <div className="mb-1 flex justify-between text-xs text-muted-foreground">
                      <span>{t("{present} din {total} membri prezenți", { present: a.presentCount, total: a.rollCount })}</span>
                      <span>{t("prag {pct} %", { pct: a.quorumPct })}</span>
                    </div>
                    <Tape value={pct} threshold={a.quorumBasis === "members" ? a.quorumPct : undefined} size="sm" />
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
