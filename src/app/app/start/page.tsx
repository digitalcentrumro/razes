import { ArrowLeftIcon, ArrowRightIcon, UsersThreeIcon } from "@phosphor-icons/react/dist/ssr";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { OnboardingShell } from "@/components/onboarding/shell";
import { getT } from "@/i18n/server";
import { invitationFirst, pendingInvitationsFor } from "@/server/invitations";
import { getSession, openableCommons, requireSession } from "@/server/session";

/**
 * Can this user already open a commons (then they are adding another one)? A commons they own that waits to be purged
 * counts: the app opens on it, with the button that cancels the deletion.
 */
async function hasCommons(userId: string) {
  return (await openableCommons(userId)).length > 0;
}

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  const _s = await getSession();
  return { title: t("Adăugați o obște") };
}

/** After sign-up, or when adding a commons: the invitations waiting for this address first, then the new-commons steps. */
export default async function StartPage({ searchParams }: { searchParams: Promise<{ mod?: string; "fara-invitatie"?: string }> }) {
  const s = await requireSession();
  const { t } = await getT();
  const sp = await searchParams;
  // Invited by email and no commons yet: the invitation comes first, not the onboarding.
  await invitationFirst(s.user, sp["fara-invitatie"]);
  const invites = await pendingInvitationsFor(s.user.email);
  // Someone who already has a commons is adding another one: different question, and a way back to the app.
  const adding = await hasCommons(s.user.id);
  // ?mod=egalitar comes from the page for egalitarian obști and preselects that register in the single-commons steps.
  const withQuery = (path: string, keepMode: boolean) => {
    const q = new URLSearchParams();
    if (keepMode && sp.mod === "egalitar") q.set("mod", "egalitar");
    if (sp["fara-invitatie"] === "1") q.set("fara-invitatie", "1");
    return q.size ? `${path}?${q}` : path;
  };
  // Nothing to choose between: without invitations or another commons, the steps start at once.
  if (!adding && invites.length === 0) redirect(withQuery("/app/obste-noua", true));
  const options = [
    {
      href: withQuery("/app/obste-noua", true),
      icon: UsersThreeIcon,
      title: adding ? t("O obște nouă, pas cu pas") : t("O singură obște sau composesorat"),
      text: adding
        ? t("Vă ghidăm prin datele obștii și regulile din statut, apoi adăugați lista membrilor.")
        : t("Pentru președinte, secretar sau membrii consiliului. Vă ghidăm pas cu pas, apoi adăugați lista membrilor."),
    },
  ];
  return (
    <OnboardingShell email={s.user.email}>
      {adding && (
        <Link href="/app" className="mb-6 inline-flex items-center gap-2 text-base font-medium text-muted-foreground hover:text-foreground mobile:mb-4">
          <ArrowLeftIcon className="size-4" /> {t("Înapoi în aplicație")}
        </Link>
      )}
      {invites.length > 0 && (
        <div className="mb-8 rounded-lg border border-brand/30 bg-brand-soft px-5 py-4 mobile:mb-6">
          <div className="font-semibold">{t("Aveți invitații care așteaptă")}</div>
          <ul className="mt-2 space-y-1.5">
            {invites.map((i) => (
              <li key={i.id}>
                <Link href={`/invitatie/${i.id}`} className="font-medium text-brand underline underline-offset-2">
                  {t("{inviter} v-a invitat în {org}", { inviter: i.inviter, org: i.orgName })}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
      <h1 className="text-page font-semibold mobile:text-[1.625rem] mobile:leading-tight">{t("Adăugați o obște")}</h1>
      <p className="mt-3 text-[1.125rem] text-muted-foreground mobile:mt-2 mobile:text-base">
        {adding ? t("Alegeți cum vreți să o adăugați.") : t("Sau acceptați întâi o invitație de mai sus.")}
      </p>
      <div className="mt-9 grid gap-5 mobile:mt-6 mobile:gap-3">
        {options.map((o) => (
          <Link
            key={o.href}
            href={o.href}
            className="group flex items-center gap-6 rounded-lg border border-border bg-background px-7 py-7 transition-colors hover:border-brand hover:bg-brand-soft/40 mobile:gap-3.5 mobile:px-4 mobile:py-4"
          >
            <span className="flex size-14 shrink-0 items-center justify-center rounded-lg bg-brand-soft text-brand mobile:size-11">
              <o.icon className="size-8" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[1.375rem] font-semibold leading-snug mobile:text-[1.125rem]">{o.title}</span>
              <span className="mt-1.5 block text-[1.0625rem] text-muted-foreground mobile:mt-1 mobile:text-xs">{o.text}</span>
            </span>
            <ArrowRightIcon className="size-6 shrink-0 mobile:size-5 text-muted-foreground transition-colors group-hover:text-brand" />
          </Link>
        ))}
      </div>
    </OnboardingShell>
  );
}
