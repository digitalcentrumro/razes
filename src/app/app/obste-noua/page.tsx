import type { Metadata } from "next";
import { NewCommonsWizard } from "@/components/onboarding/new-commons-wizard";
import { OnboardingShell } from "@/components/onboarding/shell";
import { getT } from "@/i18n/server";
import { applyRegisterMode, emptyProfileFor } from "@/lib/profile-defaults";
import { invitationFirst } from "@/server/invitations";
import { requireSession } from "@/server/session";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t("Obște nouă") };
}

export default async function NewObstePage({ searchParams }: { searchParams: Promise<{ mod?: string; "fara-invitatie"?: string }> }) {
  const s = await requireSession();
  await invitationFirst(s.user, (await searchParams)["fara-invitatie"]);
  const { locale } = await getT();
  // ?mod=egalitar (from the page for egalitarian obști) preselects one equal right per member
  const sp = await searchParams;
  const egal = sp.mod === "egalitar";
  const initial = egal ? applyRegisterMode(emptyProfileFor(locale), "egalitarian", locale) : emptyProfileFor(locale);
  return (
    <OnboardingShell email={s.user.email}>
      {/* Not keyed by language: switching RO / HU midway keeps what was typed. */}
      <NewCommonsWizard key={String(egal)} initial={initial} />
    </OnboardingShell>
  );
}
