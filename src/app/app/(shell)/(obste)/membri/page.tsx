import { PrinterIcon } from "@phosphor-icons/react/dist/ssr";
import type { Metadata } from "next";
import Link from "next/link";
import { Help } from "@/components/app/help";
import { PageHeader } from "@/components/app/page-header";
import { AddMembersButton } from "@/components/registry/add-members";
import { EmptyRegistry } from "@/components/registry/empty-registry";
import { MembersTable } from "@/components/registry/members-table";
import { Button } from "@/components/ui/button";
import { getT } from "@/i18n/server";
import { canWrite } from "@/server/actions/_run";
import { getProfile, listCommoners } from "@/server/repo";
import { requireOrg } from "@/server/session";

export async function generateMetadata(): Promise<Metadata> {
  const { orgId } = await requireOrg();
  const { t } = await getT();
  const profile = await getProfile(orgId);
  return { title: profile?.registerMode === "egalitarian" ? t("Tabelul proprietarilor") : t("Membri și cote") };
}

export default async function MembersPage({ searchParams }: { searchParams: Promise<{ adauga?: string; stare?: string }> }) {
  const { orgId, role } = await requireOrg();
  const { t } = await getT();
  const [rows, profile, sp] = await Promise.all([listCommoners(orgId), getProfile(orgId), searchParams]);
  const unit = profile?.shareUnit ?? t("cote");
  const decimals = profile?.shareDecimals ?? 2;
  const egalitarian = profile?.registerMode === "egalitarian";
  return (
    <>
      <PageHeader
        title={
          egalitarian ? (
            t("Tabelul proprietarilor")
          ) : (
            <span className="inline-flex items-center gap-2.5">
              {t("Membri și cote")} <Help topic="cota" />
            </span>
          )
        }
        description={
          egalitarian
            ? t(
                "Toți membrii obștii, fiecare cu un drept egal. Minorii apar aici de la naștere și intră pe tabel la 18 ani; intrările și ieșirile se fac cu actul lor, din pagina membrului sau din actualizarea anuală.",
              )
            : t(
                "Registrul membrilor, cu cota fiecăruia în {unit} și procentul din totalul obștii. Orice schimbare de cotă se înregistrează în registru, cu actul ei.",
                {
                  unit,
                },
              )
        }
        actions={
          rows.length > 0 && (
            <>
              <Button variant="outline" render={<Link href="/print/membri" target="_blank" />}>
                <PrinterIcon /> {t("Tipărește lista")}
              </Button>
              {canWrite(role) && <AddMembersButton unit={unit} defaultOpen={sp.adauga === "1"} egalitarian={egalitarian} />}
            </>
          )
        }
      />
      {rows.length === 0 ? (
        <EmptyRegistry unit={unit} openImport={sp.adauga === "1"} canSend={canWrite(role)} egalitarian={egalitarian} />
      ) : (
        <MembersTable rows={rows} unit={unit} decimals={decimals} initialStatus={sp.stare ?? "all"} egalitarian={egalitarian} canEdit={canWrite(role)} />
      )}
    </>
  );
}
