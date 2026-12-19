import { notFound } from "next/navigation";
import { getPrintT } from "@/components/print/locale";
import { MemberStatement } from "@/components/print/member-statement";
import { PrintToolbar } from "@/components/print/toolbar";
import { getCommoner, getProfile } from "@/server/repo";
import { requireOrg } from "@/server/session";

export default async function PrintMember({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ lang?: string }> }) {
  const { orgId } = await requireOrg();
  const { t, locale } = await getPrintT(searchParams);
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const [c, p] = await Promise.all([getCommoner(orgId, id), getProfile(orgId)]);
  if (!c || !p) notFound();
  return (
    <>
      <PrintToolbar title={t("Extras din registrul membrilor")} locale={locale} />
      <MemberStatement c={c} p={p} t={t} locale={locale} />
    </>
  );
}
