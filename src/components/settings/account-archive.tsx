"use client";
import { ArchiveIcon } from "@phosphor-icons/react";
import { useTransition } from "react";
import { Button } from "@/components/ui/button";
import { useT } from "@/i18n/client";
import { toast } from "@/lib/toast";
import { showError } from "@/lib/toast-result";
import { accountArchiveCheckAction } from "@/server/actions/account";

/**
 * "Descarcă arhiva cu toate obștile": checks the 10-minute limit first, then starts the download (the zip is written
 * while it downloads, so a big archive takes a few minutes).
 */
export function AccountArchiveButton({ variant = "outline", className }: { variant?: "default" | "outline"; className?: string }) {
  const t = useT();
  const [pending, start] = useTransition();
  return (
    <Button
      variant={variant}
      className={className}
      disabled={pending}
      onClick={() =>
        start(async () => {
          const r = await accountArchiveCheckAction();
          if (!r.ok) return void showError(r.error);
          toast.success(
            r.data.commons
              ? t("Arhiva cu {n} obști începe să se descarce. O arhivă mare poate dura câteva minute.", { n: r.data.commons })
              : t("Arhiva cu datele contului începe să se descarce."),
          );
          window.location.href = "/api/export/cont";
        })
      }
    >
      <ArchiveIcon /> {t("Descarcă arhiva cu toate obștile")}
    </Button>
  );
}
