import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { DisplaySettings } from "@/components/app/display-settings";
import { CancelAccountDeletion } from "@/components/auth/cancel-account-deletion";
import { Logo } from "@/components/brand/logo";
import { AccountArchiveButton } from "@/components/settings/account-archive";
import { getT } from "@/i18n/server";
import { fmtDateLong } from "@/lib/format";
import { getSession } from "@/server/session";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t("Cont programat pentru ștergere") };
}

/** Where an account scheduled for deletion lands after signing in: the date, and one button to keep the account. */
export default async function AccountScheduledPage() {
  const s = await getSession();
  if (!s) redirect("/autentificare");
  const when = (s.user as { deletionScheduledAt?: Date | null }).deletionScheduledAt;
  if (!when) redirect("/app");
  const { t, locale } = await getT();
  return (
    <div className="min-h-screen bg-sidebar">
      <header className="flex min-h-16 items-center justify-between border-b border-border bg-background px-8 mobile:min-h-14 mobile:px-4">
        <Link href="/">
          <Logo />
        </Link>
        <DisplaySettings />
      </header>
      <div className="mx-auto max-w-[40rem] px-8 py-10 mobile:px-4 mobile:py-6">
        <h1 className="text-page font-semibold mobile:text-[1.625rem] mobile:leading-tight">{t("Contul este programat pentru ștergere")}</h1>
        <p className="mt-3 text-[1.125rem] text-muted-foreground">
          {t(
            "Pe {date} contul {email} și obștile în care sunteți singurul utilizator se șterg definitiv. Până atunci nu se poate lucra în cont, dar puteți anula ștergerea: totul revine exact cum era.",
            { date: fmtDateLong(when, locale), email: s.user.email },
          )}
        </p>
        <CancelAccountDeletion />
        <section className="mt-10 rounded-lg border border-border bg-background p-5 mobile:p-4">
          <h2 className="text-section font-semibold">{t("Luați datele cu dumneavoastră")}</h2>
          <p className="mt-1 text-base text-muted-foreground">
            {t("Dacă ștergerea rămâne, descărcați înainte o arhivă cu toate obștile pe care le administrați (câte un folder fiecare) și datele contului.")}
          </p>
          <AccountArchiveButton className="mt-4" />
        </section>
      </div>
    </div>
  );
}
