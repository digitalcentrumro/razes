import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { DisplaySettings } from "@/components/app/display-settings";
import { Logo } from "@/components/brand/logo";
import { SetupWizard } from "@/components/onboarding/setup-wizard";
import { getT } from "@/i18n/server";
import { backupDir, localBackupOn } from "@/server/backup/local";
import { dbHolder } from "@/server/db";
import { isInstanceAdmin, userCount } from "@/server/instance";
import { recoveryCodesLeft } from "@/server/recovery";
import { getSession } from "@/server/session";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t("Configurare") };
}

/**
 * The first start of an installation: whoever opens it first creates the administrator account, keeps the recovery
 * codes and learns where the icon and the backups are. Open only while there is no account, or for that administrator
 * until the recovery codes exist (a reload in the middle of the setup comes back to them).
 */
export default async function SetupPage() {
  let step: 1 | 3 = 1;
  let email = "";
  if ((await userCount()) > 0) {
    const s = await getSession();
    if (!s || !isInstanceAdmin(s.user as { role?: string })) redirect("/autentificare");
    if ((await recoveryCodesLeft(s.user.id)) > 0) redirect("/app");
    step = 3;
    email = s.user.email;
  }
  return (
    <div className="min-h-screen bg-sidebar">
      <header className="flex min-h-16 items-center justify-between border-b border-border bg-background px-8 mobile:min-h-14 mobile:px-4">
        <Logo />
        <DisplaySettings />
      </header>
      <main className="mx-auto max-w-[44rem] px-8 py-10 mobile:px-4 mobile:pt-6">
        <SetupWizard
          initialStep={step}
          initialEmail={email}
          windows={process.env.RAZES_INSTALLER === "windows"}
          backup={localBackupOn() ? backupDir() : null}
          builtInDb={dbHolder.kind === "pglite"}
        />
      </main>
    </div>
  );
}
