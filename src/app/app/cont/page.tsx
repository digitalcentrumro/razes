import { ArrowLeftIcon } from "@phosphor-icons/react/dist/ssr";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { OnboardingShell } from "@/components/onboarding/shell";
import { InstallationPanel } from "@/components/settings/installation";
import { AccountPanel } from "@/components/settings/panels";
import { RecoveryCodesPanel } from "@/components/settings/recovery";
import { TwoFactorPanel } from "@/components/settings/two-factor";
import { getT } from "@/i18n/server";
import { readonlyDemo } from "@/server/demo-mode";
import { installationInfo } from "@/server/installation";
import { isInstanceAdmin } from "@/server/instance";
import { recoveryCodesLeft } from "@/server/recovery";
import { openableCommons, requireSession } from "@/server/session";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t("Contul meu") };
}

/**
 * The person's own account (sign-in security, deleting the account) without needing a commons: reached from the
 * header of the setup pages, so someone whose commons are all gone is never left without it. Inside the app the same
 * panels live under Setări.
 */
export default async function AccountPage() {
  if (readonlyDemo) redirect("/app");
  const s = await requireSession();
  const { t } = await getT();
  const inApp = (await openableCommons(s.user.id)).length > 0;
  return (
    <OnboardingShell email={s.user.email}>
      <Link
        href={inApp ? "/app" : "/app/start"}
        className="mb-6 inline-flex items-center gap-2 text-base font-medium text-muted-foreground hover:text-foreground mobile:mb-4"
      >
        <ArrowLeftIcon className="size-4" /> {inApp ? t("Înapoi în aplicație") : t("Înapoi")}
      </Link>
      <h1 className="text-page font-semibold mobile:text-[1.625rem] mobile:leading-tight">{t("Contul meu")}</h1>
      <p className="mt-3 text-[1.125rem] text-muted-foreground mobile:mt-2 mobile:text-base">{s.user.email}</p>
      <div className="mt-9 space-y-8 mobile:mt-6">
        <RecoveryCodesPanel left={await recoveryCodesLeft(s.user.id)} email={s.user.email} />
        <TwoFactorPanel enabled={!!s.user.twoFactorEnabled} />
        <AccountPanel email={s.user.email} canExport={false} />
        {isInstanceAdmin(s.user as { role?: string }) && <InstallationPanel info={await installationInfo()} />}
      </div>
    </OnboardingShell>
  );
}
