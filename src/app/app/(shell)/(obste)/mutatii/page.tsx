import { ListChecksIcon, MicrosoftExcelLogoIcon, PlusIcon } from "@phosphor-icons/react/dist/ssr";
import type { Metadata } from "next";
import Link from "next/link";
import { Help } from "@/components/app/help";
import { PageHeader } from "@/components/app/page-header";
import { Ledger } from "@/components/mutations/ledger";
import { Button } from "@/components/ui/button";
import { getT } from "@/i18n/server";
import { getProfile, listMutations } from "@/server/repo";
import { requireOrg } from "@/server/session";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t("Schimbări în registru") };
}

export default async function MutationsPage() {
  const { orgId } = await requireOrg();
  const { t } = await getT();
  const [rows, profile] = await Promise.all([listMutations(orgId, 500), getProfile(orgId)]);
  const egalitarian = profile?.registerMode === "egalitarian";
  return (
    <>
      <PageHeader
        title={
          <span className="inline-flex items-center gap-2.5">
            {t("Schimbări în registru")} <Help topic="schimbare" />
          </span>
        }
        description={
          egalitarian
            ? t(
                "Registrul schimbărilor: fiecare intrare pe tabel și fiecare ieșire, cu actul ei, cine a înregistrat-o și când. Nimic nu se șterge; o greșeală se anulează printr-o contra-înregistrare.",
              )
            : t(
                "Registrul schimbărilor: fiecare moștenire, transfer sau corecție, cu actul ei, cine a înregistrat-o și când. Nimic nu se șterge; o greșeală se anulează printr-o contra-înregistrare.",
              )
        }
        actions={
          <>
            <Button variant="outline" render={<a href="/api/export/xlsx?ce=mutatii" download />} className="mobile:hidden">
              <MicrosoftExcelLogoIcon /> {t("Export Excel")}
            </Button>
            {egalitarian ? (
              <Button render={<Link href="/app/tabel-anual" />}>
                <ListChecksIcon /> {t("Actualizarea anuală a tabelului")}
              </Button>
            ) : (
              <Button render={<Link href="/app/mutatii/nou" />}>
                <PlusIcon /> {t("Schimbare nouă")}
              </Button>
            )}
          </>
        }
      />
      <Ledger
        rows={rows.map((r) => ({
          id: r.id,
          kind: r.kind,
          summary: r.summary,
          docType: r.docType,
          docNumber: r.docNumber,
          docDate: r.docDate,
          docIssuer: r.docIssuer,
          notes: r.notes,
          effectiveDate: r.effectiveDate,
          createdAt: r.createdAt.toISOString(),
          author: r.author,
          reversedById: r.reversedById,
          reversesId: r.reversesId,
          entries: r.entries,
        }))}
        unit={profile?.shareUnit ?? t("cote")}
        decimals={profile?.shareDecimals ?? 2}
        egalitarian={egalitarian}
      />
    </>
  );
}
