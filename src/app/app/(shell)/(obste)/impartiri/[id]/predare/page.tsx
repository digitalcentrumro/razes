import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { DeliveryMode } from "@/components/distributions/delivery-mode";
import { getT } from "@/i18n/server";
import { canWrite } from "@/server/actions/_run";
import { getDistribution } from "@/server/repo";
import { requireOrg } from "@/server/session";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { orgId } = await requireOrg();
  const { t } = await getT();
  const id = (await params).id;
  const d = /^[0-9a-f-]{36}$/.test(id) ? await getDistribution(orgId, id).catch(() => null) : null;
  return { title: d ? t("Predare: {title}", { title: d.title }) : t("Predare") };
}

/** Phone / tablet screen for handing out: search, big rows, one button per member. */
export default async function DeliveryPage({ params }: { params: Promise<{ id: string }> }) {
  const { orgId, role } = await requireOrg();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  // Handing out is ticking deliveries: a read-only colleague sees the sheet instead.
  if (!canWrite(role)) redirect(`/app/impartiri/${id}`);
  const d = await getDistribution(orgId, id);
  if (!d) notFound();
  return (
    <DeliveryMode
      d={{ id: d.id, title: d.title, kind: d.kind as "wood" | "money", unit: d.unit, status: d.status }}
      rows={d.rows.map((r) => ({
        id: r.id,
        commonerId: r.commonerId,
        fullName: r.fullName,
        registryNo: r.registryNo,
        locality: r.locality,
        amount: Number(r.amount),
        net: Number(r.net),
        deliveredAt: r.deliveredAt?.toISOString() ?? null,
      }))}
    />
  );
}
