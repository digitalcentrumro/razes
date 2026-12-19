"use client";
import { DesktopIcon } from "@phosphor-icons/react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { useT } from "@/i18n/client";

const COOKIE = "razes_mobile_ok";

/**
 * The app runs everywhere; phones and tablets (< 1024px) get the compact layout. The first time someone opens the app
 * on a small screen, a short note says the full experience is on a computer and lets them carry on here. The choice is
 * remembered for a year; on desktop nothing is ever shown.
 */
export function WithMobileNotice({ children }: { children: React.ReactNode }) {
  return (
    <>
      {children}
      <MobileNotice />
    </>
  );
}

function MobileNotice() {
  const t = useT();
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const small = window.matchMedia("(width < 1024px)").matches;
    if (small && !document.cookie.split("; ").some((c) => c.startsWith(`${COOKIE}=`))) setOpen(true);
  }, []);
  const dismiss = () => {
    // biome-ignore lint/suspicious/noDocumentCookie: plain preference cookie
    document.cookie = `${COOKIE}=1; path=/; max-age=31536000; samesite=lax`;
    setOpen(false);
  };
  return (
    <Dialog open={open} onOpenChange={(o) => !o && dismiss()}>
      <DialogContent showCloseButton={false} className="mobile:gap-4">
        <span className="flex size-11 items-center justify-center rounded-full bg-brand-soft text-brand">
          <DesktopIcon className="size-6" />
        </span>
        <div className="space-y-2">
          <DialogTitle className="font-heading text-section font-semibold">{t("Pe calculator, Răzeș arată tot ce poate")}</DialogTitle>
          <DialogDescription className="text-base text-muted-foreground">
            {t(
              "Registrul complet, tabelele late și documentele de tipărit se lucrează cel mai bine pe un laptop sau desktop. Pe telefon aveți o variantă compactă, bună pentru verificări și treburi rapide pe drum.",
            )}
          </DialogDescription>
        </div>
        <Button className="w-full" onClick={dismiss}>
          {t("Continuă pe telefon")}
        </Button>
      </DialogContent>
    </Dialog>
  );
}
