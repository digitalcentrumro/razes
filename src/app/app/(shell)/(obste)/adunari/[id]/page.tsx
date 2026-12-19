import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AssemblyRoom } from "@/components/assemblies/assembly-room";
import { DocumentList, UploadDocument } from "@/components/documents/documents";
import { getT } from "@/i18n/server";
import { canWrite } from "@/server/actions/_run";
import { listDocuments } from "@/server/documents";
import { getAssembly, getProfile } from "@/server/repo";
import { requireOrg } from "@/server/session";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t("Adunare generală") };
}

export default async function AssemblyPage({ params }: { params: Promise<{ id: string }> }) {
  const { orgId, role } = await requireOrg();
  const { t } = await getT();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const [a, profile, docs] = await Promise.all([getAssembly(orgId, id), getProfile(orgId), listDocuments(orgId, { assemblyId: id })]);
  if (!a) notFound();
  return (
    <>
      <div className="mb-5 text-base text-muted-foreground mobile:mb-3 mobile:text-xs">
        <Link href="/app/adunari" className="hover:text-foreground">
          {t("Adunări generale")}
        </Link>{" "}
        / {a.title}
      </div>
      <AssemblyRoom
        assembly={{
          id: a.id,
          title: a.title,
          kind: a.kind,
          heldAt: a.heldAt,
          location: a.location,
          call: a.call,
          status: a.status,
          votingMode: a.votingMode as "equal" | "weighted",
          quorumBasis: a.quorumBasis as "members" | "shares",
          quorumPct: a.quorumPct,
          chair: a.chair,
          secretary: a.secretary,
          closedAt: a.closedAt?.toISOString() ?? null,
        }}
        roll={a.roll.map((r) => ({
          commonerId: r.commonerId,
          fullName: r.fullName,
          registryNo: r.registryNo,
          locality: r.locality,
          sharesUnits: r.sharesUnits,
          presence: r.presence as "absent" | "present" | "proxy",
          proxyName: r.proxyName,
        }))}
        items={a.items.map((i) => ({ id: i.id, position: i.position, title: i.title, majority: i.majority as "simple" | "absolute" | "two_thirds" }))}
        votes={a.votes.map((v) => ({ agendaItemId: v.agendaItemId, commonerId: v.commonerId, choice: v.choice as "for" | "against" | "abstain" }))}
        unit={profile?.shareUnit ?? t("cote")}
        decimals={profile?.shareDecimals ?? 2}
        egalitarian={profile?.registerMode === "egalitarian"}
        readOnly={!canWrite(role)}
      />
      <section className="mt-10">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-section font-semibold">{t("Documentele adunării")}</h2>
            <p className="text-base text-muted-foreground">{t("Procesul-verbal semnat, lista de prezență cu semnături, procurile, scanate.")}</p>
          </div>
          {canWrite(role) && (
            <UploadDocument assemblyId={a.id} defaultKind="minutes" variant="outline" label={t("Încarcă un document scanat")} demo={!!profile?.isDemo} />
          )}
        </div>
        <DocumentList
          docs={docs.map((d) => ({ ...d, createdAt: d.createdAt.toISOString() }))}
          canEdit={canWrite(role)}
          hide={{ assembly: true }}
          local={profile?.isDemo ? { assemblyId: a.id } : undefined}
          empty={t("Niciun document încărcat pentru această adunare.")}
        />
      </section>
    </>
  );
}
