import "@fontsource-variable/bricolage-grotesque";
import "@fontsource-variable/hanken-grotesk";
import "./globals.css";
import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import { Toaster } from "sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { I18nProvider } from "@/i18n/client";
import { getT } from "@/i18n/server";
import { BRAND } from "@/lib/brand";
import { SITE_DESCRIPTION_SHORT } from "@/lib/site-description";

export async function generateMetadata(): Promise<Metadata> {
  const { t, locale } = await getT();
  return {
    title: { default: t("Răzeș — registrul obștii, la zi"), template: "%s · Răzeș" },
    description: t(SITE_DESCRIPTION_SHORT),
    applicationName: BRAND.name,
    formatDetection: { telephone: false, email: false, address: false },
    robots: { index: false, follow: false },
    appleWebApp: { capable: true, title: BRAND.name, statusBarStyle: "default" },
    other: { "content-language": locale },
  };
}

/** Light theme only (DESIGN.md): the browser chrome matches the canvas. */
export const viewport: Viewport = {
  themeColor: BRAND.colors.canvas,
  colorScheme: "light",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const { locale } = await getT();
  const textSize = (await cookies()).get("razes_text")?.value;
  return (
    <html lang={locale} className="h-full" data-text={textSize === "lg" || textSize === "xl" ? textSize : undefined}>
      <body className="min-h-full">
        <I18nProvider locale={locale}>
          <TooltipProvider delay={300}>{children}</TooltipProvider>
        </I18nProvider>
        {/*
          Notifications (src/lib/toast.ts): bottom-right on a computer, where they never cover the page title or the top bar; above the tab bar on phones and tablets (--toast-bottom in globals.css). They scale with the UI
          (rem) and the A A A switch, are colored by type, pause on hover, and at most three are stacked.
        */}
        <Toaster
          position="bottom-right"
          richColors
          closeButton
          duration={6000}
          visibleToasts={3}
          offset={{ right: "1.5rem", bottom: "var(--toast-bottom)", top: "1.25rem", left: "1.5rem" }}
          mobileOffset={{ bottom: "var(--toast-bottom)", left: "0.75rem", right: "0.75rem", top: "0.75rem" }}
          style={{ "--width": "min(28rem, calc(100vw - 2rem))" } as React.CSSProperties}
          toastOptions={{
            classNames: {
              toast:
                "!rounded-xl !border !px-5 !py-4 !gap-3 !text-[1.0714rem] !leading-normal !font-sans !shadow-[0_0.75rem_2rem_-0.5rem_oklch(0.2_0.02_150/0.25)]",
              title: "!text-[1.0714rem] !font-medium",
              description: "!text-base",
              icon: "!size-5 [&>svg]:!size-5",
              actionButton: "!h-11 !rounded-md !px-3 !text-base !bg-primary !text-primary-foreground !font-medium",
              closeButton: "!size-8 !border-border !bg-background !text-muted-foreground",
            },
          }}
        />
      </body>
    </html>
  );
}
