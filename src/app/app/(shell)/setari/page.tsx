import { and, count, eq, gt, isNull } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/app/page-header";
import { AuditPanel } from "@/components/settings/audit-panel";
import { DeleteCommonsSection } from "@/components/settings/delete-commons";
import { InstallationPanel } from "@/components/settings/installation";
import { AccountPanel, TeamPanel } from "@/components/settings/panels";
import { ProfileForm, type ProfileValues } from "@/components/settings/profile-form";
import { RecoveryCodesPanel } from "@/components/settings/recovery";
import { TwoFactorPanel } from "@/components/settings/two-factor";
import { i18nKey } from "@/i18n/ro";
import { getT } from "@/i18n/server";
import { cn } from "@/lib/utils";
import { db, schema } from "@/server/db";
import { readonlyDemo } from "@/server/demo-mode";
import { installationInfo } from "@/server/installation";
import { isInstanceAdmin } from "@/server/instance";
import { inviteTargets } from "@/server/invitations";
import { recoveryCodesLeft } from "@/server/recovery";
import { getProfile } from "@/server/repo";
import { deletionScheduledAt, requireOrg } from "@/server/session";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t("Setări") };
}

const TABS = [
  { id: "obste", label: i18nKey("Obște și statut") },
  { id: "echipa", label: i18nKey("Echipă") },
  { id: "jurnal", label: i18nKey("Jurnal") },
  { id: "securitate", label: i18nKey("Securitate") },
  { id: "cont", label: i18nKey("Date și cont") },
  { id: "instalare", label: i18nKey("Instalare") },
];

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { orgId, user, role } = await requireOrg();
  const { t } = await getT();
  const sp = await searchParams;
  // A commons waiting to be purged has nothing left to set up; the person's own account still does.
  const deleting = !!(await deletionScheduledAt(orgId));
  const instanceAdmin = isInstanceAdmin(user as { role?: string });
  // The public demo shows the commons' settings and journal, not the visitor's own account.
  const tabs = (deleting ? TABS.filter((x) => x.id === "securitate" || x.id === "cont") : TABS)
    .filter((x) => x.id !== "instalare" || instanceAdmin)
    .filter((x) => !readonlyDemo || ["obste", "echipa", "jurnal"].includes(x.id));
  const tab = tabs.some((x) => x.id === sp.tab) ? (sp.tab as string) : tabs[0].id;
  const [profile, [org], [members]] = await Promise.all([
    getProfile(orgId),
    db.select().from(schema.organization).where(eq(schema.organization.id, orgId)),
    db
      .select({ n: count() })
      .from(schema.commoner)
      .where(and(eq(schema.commoner.organizationId, orgId), isNull(schema.commoner.deletedAt))),
  ]);
  const isAdmin = ["owner", "admin"].includes(role);

  return (
    <>
      <PageHeader
        title={t("Setări")}
        description={`${org?.name ?? ""} · ${deleting ? `${t("În curs de ștergere")} · ` : ""}${t("rolul tău: {role}", { role: role === "owner" ? t("proprietar") : role === "admin" ? t("administrator") : t("doar citire") })}`}
      />
      <nav
        aria-label={t("Setări")}
        className="mb-8 flex flex-wrap items-center gap-1 border-b border-border pb-2 mobile:-mx-4 mobile:mb-6 mobile:flex-nowrap mobile:overflow-x-auto mobile:px-4 mobile:[scrollbar-width:none]"
      >
        {tabs.map((x) => (
          <Link
            key={x.id}
            aria-current={tab === x.id ? "page" : undefined}
            href={`/app/setari?tab=${x.id}`}
            className={cn(
              "rounded-md px-3 py-2.5 font-medium text-muted-foreground hover:bg-sidebar hover:text-foreground mobile:shrink-0 mobile:whitespace-nowrap",
              tab === x.id && "bg-brand-soft font-semibold text-brand",
            )}
          >
            {t(x.label)}
          </Link>
        ))}
      </nav>
      <div className="@container/settings max-w-[66rem]">
        {tab === "obste" && profile && org && (
          <>
            {!isAdmin && (
              <p className="mb-4 rounded-md bg-secondary px-4 py-2 text-base text-muted-foreground">{t("Doar administratorii pot schimba aceste setări.")}</p>
            )}
            <ProfileForm
              mode="edit"
              modeLocked={(members?.n ?? 0) > 0}
              initial={{
                name: org.name,
                legalName: profile.legalName,
                kind: profile.kind as ProfileValues["kind"],
                cif: profile.cif ?? "",
                county: profile.county ?? "",
                locality: profile.locality ?? "",
                registryInfo: profile.registryInfo ?? "",
                forestOffice: profile.forestOffice ?? "",
                registerMode: profile.registerMode === "egalitarian" ? "egalitarian" : "shares",
                shareUnit: profile.shareUnit,
                shareDecimals: profile.shareDecimals,
                votingMode: profile.votingMode as ProfileValues["votingMode"],
                quorumBasis: profile.quorumBasis as ProfileValues["quorumBasis"],
                quorumPct: profile.quorumPct,
                secondCallQuorumPct: profile.secondCallQuorumPct,
              }}
            />
          </>
        )}
        {tab === "echipa" && (
          <TeamPanel
            isAdmin={isAdmin}
            isOwner={role === "owner"}
            currentOrgId={orgId}
            targets={isAdmin ? await inviteTargets(user.id) : []}
            members={(
              await db
                .select({
                  id: schema.member.id,
                  role: schema.member.role,
                  name: schema.user.name,
                  email: schema.user.email,
                  jobTitle: schema.member.jobTitle,
                })
                .from(schema.member)
                .innerJoin(schema.user, eq(schema.user.id, schema.member.userId))
                .where(eq(schema.member.organizationId, orgId))
            ).map((m) => ({ ...m, you: m.email === user.email }))}
            invitations={
              await db
                .select({ id: schema.invitation.id, email: schema.invitation.email, role: schema.invitation.role, expiresAt: schema.invitation.expiresAt })
                .from(schema.invitation)
                .where(and(eq(schema.invitation.organizationId, orgId), eq(schema.invitation.status, "pending"), gt(schema.invitation.expiresAt, new Date())))
                .then((rows) => rows.map((r) => ({ ...r, expiresAt: r.expiresAt.toISOString() })))
            }
          />
        )}
        {tab === "jurnal" && <AuditPanel orgId={orgId} />}
        {tab === "securitate" && (
          <div className="space-y-6">
            <RecoveryCodesPanel left={await recoveryCodesLeft(user.id)} email={user.email} />
            <TwoFactorPanel enabled={!!user.twoFactorEnabled} />
          </div>
        )}
        {tab === "instalare" && instanceAdmin && <InstallationPanel info={await installationInfo()} />}
        {tab === "cont" && (
          <div className="space-y-8">
            <AccountPanel email={user.email} canExport={isAdmin && !deleting} />
            {role === "owner" && profile && !profile.isDemo && org && !deleting && <DeleteCommonsSection orgName={org.name} />}
          </div>
        )}
      </div>
    </>
  );
}
