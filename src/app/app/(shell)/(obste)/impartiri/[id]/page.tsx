import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { DistributionSheet } from "@/components/distributions/distribution-sheet";
import { getT } from "@/i18n/server";
import { canWrite } from "@/server/actions/_run";
import { getDistribution, getProfile, listCommoners } from "@/server/repo";
import { requireOrg } from "@/server/session";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { orgId } = await requireOrg();
  const { t } = await getT();
  const id = (await params).id;
  const d = /^[0-9a-f-]{36}$/.test(id) ? await getDistribution(orgId, id).catch(() => null) : null;
  return { title: d?.title ?? t("Împărțire") };
}

export default async function DistributionPage({ params }: { params: Promise<{ id: string }> }) {
  const { orgId, role } = await requireOrg();
  const { t } = await getT();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const [d, profile, members] = await Promise.all([getDistribution(orgId, id), getProfile(orgId), listCommoners(orgId)]);
  if (!d) notFound();
  const unitsById = new Map(members.map((m) => [m.id, m.units]));
  return (
    <>
      <div className="mb-5 text-base text-muted-foreground mobile:mb-3 mobile:text-xs">
        <Link href="/app/impartiri" className="hover:text-foreground">
          {t("Împărțiri")}
        </Link>{" "}
        / {d.title}
      </div>
      <DistributionSheet
        d={{
          id: d.id,
          title: d.title,
          kind: d.kind as "wood" | "money",
          unit: d.unit,
          totalAmount: Number(d.totalAmount),
          basis: d.basis,
          capPerMember: d.capPerMember ? Number(d.capPerMember) : null,
          taxPct: Number(d.taxPct),
          status: d.status,
          decidedBy: d.decidedBy,
          createdAt: d.createdAt.toISOString(),
        }}
        rows={d.rows.map((r) => ({
          id: r.id,
          commonerId: r.commonerId,
          fullName: r.fullName,
          registryNo: r.registryNo,
          locality: r.locality,
          shares: unitsById.get(r.commonerId) ?? 0,
          amount: Number(r.amount),
          tax: Number(r.tax),
          net: Number(r.net),
          deliveredAt: r.deliveredAt?.toISOString() ?? null,
        }))}
        shareUnit={profile?.shareUnit ?? t("cote")}
        decimals={profile?.shareDecimals ?? 2}
        readOnly={!canWrite(role)}
        egalitarian={profile?.registerMode === "egalitarian"}
      />
    </>
  );
}
