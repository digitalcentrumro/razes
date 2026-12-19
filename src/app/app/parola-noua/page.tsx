import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { NewPasswordForm } from "@/components/auth/forms";
import { OnboardingShell } from "@/components/onboarding/shell";
import { getT } from "@/i18n/server";
import { chooseNewPasswordAction } from "@/server/actions/password";
import { getSession } from "@/server/session";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t("Alegeți o parolă nouă") };
}

/** Where a temporary password leads (src/server/session.ts sends every page here until it is replaced). */
export default async function NewPasswordPage() {
  const s = await getSession();
  if (!s) redirect("/autentificare");
  if (!(s.user as { passwordTemporary?: boolean | null }).passwordTemporary) redirect("/app");
  return (
    <OnboardingShell email={s.user.email}>
      <div className="mx-auto max-w-[28rem]">
        <NewPasswordForm action={chooseNewPasswordAction} />
      </div>
    </OnboardingShell>
  );
}
