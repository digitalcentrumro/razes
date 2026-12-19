import Link from "next/link";
import { DisplaySettings } from "@/components/app/display-settings";
import { Logo } from "@/components/brand/logo";
import { WithMobileNotice } from "@/components/mobile-notice";
import { cn } from "@/lib/utils";
import { AccountMenu } from "./account-menu";

/** Frame of the pages outside a commons (/app/start, /app/obste-noua, /app/cont): logo, account, language. */
export function OnboardingShell({ email, wide = false, children }: { email: string; wide?: boolean; children: React.ReactNode }) {
  return (
    <WithMobileNotice>
      <div className="min-h-screen bg-sidebar">
        <header className="flex min-h-16 flex-wrap items-center justify-between border-b border-border bg-background px-8 mobile:min-h-14 mobile:gap-3 mobile:px-4">
          <Link href="/app">
            <Logo />
          </Link>
          <div className="flex items-center gap-2">
            <AccountMenu email={email} />
            <DisplaySettings />
          </div>
        </header>
        <main className={cn("mx-auto px-8 py-10 mobile:px-4 mobile:pt-6 mobile:pb-12", wide ? "max-w-[68rem]" : "max-w-[50rem]")}>{children}</main>
      </div>
    </WithMobileNotice>
  );
}
