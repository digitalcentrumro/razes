import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { MutationForm } from "@/components/mutations/mutation-form";
import { getT } from "@/i18n/server";
import { canWrite } from "@/server/actions/_run";
import { getProfile, listCommoners } from "@/server/repo";
import { requireOrg } from "@/server/session";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t("Schimbare nouă") };
}

export default async function NewMutationPage({ searchParams }: { searchParams: Promise<{ tip?: string; membru?: string }> }) {
  const { orgId, role } = await requireOrg();
  const { t } = await getT();
  // Read-only colleagues (e.g. the auditor) would fill the whole form only to be refused at the end: say it up front.
  if (!canWrite(role))
    return (
      <div className="max-w-[48rem] rounded-lg border border-border bg-secondary/40 px-6 py-5">
        <h1 className="text-section font-semibold">{t("Schimbare nouă")}</h1>
        <p className="mt-2 text-base text-muted-foreground">
          {t("Ai acces doar pentru citire în această obște. Cere unui administrator să facă modificarea.")}
        </p>
        <Link href="/app/mutatii" className="mt-3 inline-block text-base text-brand underline underline-offset-2">
          {t("Schimbări în registru")}
        </Link>
      </div>
    );
  const [rows, profile, sp] = await Promise.all([listCommoners(orgId), getProfile(orgId), searchParams]);
  // Egalitarian commons have no shares to inherit, transfer or correct: entries and exits live on the yearly update page.
  if (profile?.registerMode === "egalitarian") redirect("/app/tabel-anual");
  const tip = sp.tip === "transfer" ? "transfer" : sp.tip === "corectie" ? "correction" : "inheritance";
  return (
    <div className="max-w-[77.1429rem]">
      <div className="mb-5 text-base text-muted-foreground">
        <Link href="/app/mutatii" className="hover:text-foreground">
          {t("Schimbări în registru")}
        </Link>{" "}
        / {t("Schimbare nouă")}
      </div>
      <MutationForm
        members={rows.map((r) => ({ id: r.id, fullName: r.fullName, registryNo: r.registryNo, units: r.units, status: r.status, locality: r.locality }))}
        unit={profile?.shareUnit ?? t("cote")}
        decimals={profile?.shareDecimals ?? 2}
        initialKind={tip}
        initialMember={sp.membru ?? null}
      />
    </div>
  );
}
