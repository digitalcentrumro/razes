import type { Metadata } from "next";
import Link from "next/link";
import { DisplaySettings } from "@/components/app/display-settings";
import { Logo } from "@/components/brand/logo";
import { Tape } from "@/components/tape";
import { getT } from "@/i18n/server";

/** Sign-in, sign-up and password pages stay out of search results (next.config.ts also sends X-Robots-Tag: noindex). */
export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return {
    description: t("Intrați în contul Răzeș sau creați unul gratuit: registrul obștii, adunările generale și împărțirile, într-un singur loc."),
    robots: { index: false, follow: true },
  };
}

export default async function AuthLayout({ children }: { children: React.ReactNode }) {
  const { t } = await getT();
  return (
    <div className="@container mx-auto flex min-h-screen max-w-[82rem] flex-col px-8 mobile:px-5">
      <header className="flex items-center justify-between border-b border-border py-4 mobile:py-2.5 mobile:pt-[max(0.625rem,env(safe-area-inset-top))]">
        <Link href="/" aria-label={t("Răzeș, acasă")}>
          <Logo className="mobile:text-[1.375rem] mobile:[&_svg]:size-6" />
        </Link>
        <div className="flex items-center gap-3">
          <DisplaySettings />
        </div>
      </header>
      <main className="grid flex-1 items-center justify-items-center gap-12 py-10 @min-[59rem]:grid-cols-2 mobile:items-start mobile:py-7">
        <div className="w-full max-w-[28rem]">{children}</div>
        <aside className="w-full max-w-[35rem] rounded-lg bg-sidebar p-8 mobile:hidden">
          <p className="font-heading text-page font-semibold tracking-[-0.02em]">
            {t("Fiecare cotă, fiecare moștenitor și fiecare metru cub de lemn — cu actul lui.")}
          </p>
          <div className="mt-6 border-t border-border pt-5">
            <div className="flex flex-wrap items-baseline gap-2 justify-between text-base">
              <span className="font-medium">{t("Cvorum AG 2026 · pe cote")}</span>
              <span className="tabular text-muted-foreground">{t("64,2 % prezenți · prag 51 %")}</span>
            </div>
            <Tape value={64.2} threshold={51} className="mt-3" />
            <p className="mt-3 text-xs text-muted-foreground">{t("Adunarea este statutară. Hotărârile se pot contesta până pe 06.04.2026.")}</p>
          </div>
        </aside>
      </main>
      <footer className="py-4 text-xs text-muted-foreground mobile:pb-[max(1rem,env(safe-area-inset-bottom))]">
        © {new Date().getFullYear()} Răzeș · {t("registrul obștii, la zi")}
      </footer>
    </div>
  );
}
