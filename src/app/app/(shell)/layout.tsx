import { eq } from "drizzle-orm";
import { CommandCenter } from "@/components/app/command-center";
import { CommonsCountyProvider } from "@/components/app/commons-county";
import { MobileTabbar, MobileTopbar } from "@/components/app/mobile-nav";
import { Sidebar } from "@/components/app/sidebar";
import { Topbar } from "@/components/app/topbar";
import { WithMobileNotice } from "@/components/mobile-notice";
import { getT } from "@/i18n/server";
import { db, schema } from "@/server/db";
import { DEMO_INSTALL_URL, readonlyDemo } from "@/server/demo-mode";
import { getProfile } from "@/server/repo";
import { requireOrg } from "@/server/session";

export default async function ShellLayout({ children }: { children: React.ReactNode }) {
  const { user, orgId, role } = await requireOrg();
  const memberships = await db
    .select({
      id: schema.organization.id,
      name: schema.organization.name,
      role: schema.member.role,
      jobTitle: schema.member.jobTitle,
      deletionScheduledAt: schema.commonsProfile.deletionScheduledAt,
    })
    .from(schema.member)
    .innerJoin(schema.organization, eq(schema.organization.id, schema.member.organizationId))
    .leftJoin(schema.commonsProfile, eq(schema.commonsProfile.organizationId, schema.member.organizationId))
    .where(eq(schema.member.userId, user.id));
  // A commons scheduled for deletion is gone for the team; only its owner still sees it (to cancel the deletion). The
  // open one is always listed, so the menu can name it.
  const orgs = memberships
    .filter((m) => !m.deletionScheduledAt || m.role === "owner" || m.id === orgId)
    .map((m) => ({ id: m.id, name: m.name, title: m.jobTitle ?? null, deletionAt: m.deletionScheduledAt?.toISOString() ?? null }));
  const active = memberships.find((m) => m.id === orgId);
  // The commons pages show the restore notice instead ((obste)/layout.tsx); the frame stays, without the commons' own links.
  const deleting = !!active?.deletionScheduledAt;
  const [profile, { t }] = await Promise.all([getProfile(orgId), getT()]);
  const nav = {
    registerMode: profile?.registerMode,
    orgs,
    activeOrgId: orgId,
    // Who the person is here: their function in the open commons ("Contabil", "Cenzor").
    user: { name: user.name, email: user.email, identity: active?.jobTitle ?? null },
    deleting,
  };
  const readOnly = role !== "owner" && role !== "admin";
  return (
    <WithMobileNotice>
      <CommandCenter registerMode={profile?.registerMode}>
        <CommonsCountyProvider county={profile?.county ?? null}>
          <div className="flex min-h-screen">
            <Sidebar {...nav} />
            <div className="flex min-w-0 flex-1 flex-col">
              {readonlyDemo && (
                <div
                  role="status"
                  className="no-print flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-border bg-brand-soft px-[clamp(1.25rem,3vw,3rem)] py-2 text-base mobile:px-4"
                >
                  <span className="flex-[1_1_20rem]">
                    <b className="font-semibold">{t("Demo doar de citit.")}</b>{" "}
                    {t("Obștile sunt fictive; puteți vedea, căuta și tipări orice, dar nu se poate modifica nimic.")}
                  </span>
                  <a href="/app?tur=1" className="font-semibold text-brand underline underline-offset-4">
                    {t("Turul demo")}
                  </a>
                  <a href={DEMO_INSTALL_URL} className="font-semibold text-brand underline underline-offset-4">
                    {t("Instalează Răzeș pentru obștea ta")}
                  </a>
                </div>
              )}
              {!deleting && readOnly && !readonlyDemo && (
                <div role="status" className="border-b border-border bg-secondary px-[clamp(1.25rem,3vw,3rem)] py-2 text-base mobile:px-4">
                  {t("Aveți acces doar pentru citire: puteți vedea, căuta, tipări și exporta, dar nu puteți face modificări.")}
                </div>
              )}
              <MobileTopbar orgs={orgs} activeOrgId={orgId} />
              <Topbar />
              <main className="mx-auto w-full @container max-w-[94rem] min-w-0 flex-1 px-[clamp(1.25rem,3vw,3rem)] pt-7 pb-16 mobile:px-4 mobile:pt-5 mobile:pb-[calc(5.5rem+env(safe-area-inset-bottom))]">
                {children}
              </main>
            </div>
            <MobileTabbar {...nav} />
          </div>
        </CommonsCountyProvider>
      </CommandCenter>
    </WithMobileNotice>
  );
}
