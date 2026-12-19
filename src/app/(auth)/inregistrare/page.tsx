import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { SignUpForm } from "@/components/auth/forms";
import { getT } from "@/i18n/server";
import { signupOpen, userCount } from "@/server/instance";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t("Creează cont") };
}

/** New accounts come with an invitation link (?next=/invitatie/…), unless the installation opened registration. */
export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  if ((await userCount()) === 0) redirect("/configurare");
  const { next } = await searchParams;
  if (!next?.startsWith("/invitatie/") && !(await signupOpen())) {
    const { t } = await getT();
    return (
      <div>
        <h1 className="text-page font-semibold mobile:text-[1.625rem] mobile:leading-tight">{t("Contul se face cu o invitație")}</h1>
        <p className="mt-3 text-muted-foreground">
          {t(
            "Pe acest Răzeș, conturile noi se fac din linkul de invitație primit de la proprietarul sau administratorul obștii. Cereți-le linkul și deschideți-l.",
          )}
        </p>
        <p className="mt-6 text-base text-muted-foreground">
          <Link href="/autentificare" className="hover:text-foreground">
            ← {t("Înapoi la autentificare")}
          </Link>
        </p>
      </div>
    );
  }
  return <SignUpForm />;
}
