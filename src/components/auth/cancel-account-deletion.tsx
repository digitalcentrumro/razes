"use client";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { Button } from "@/components/ui/button";
import { useT } from "@/i18n/client";
import { authClient } from "@/lib/auth-client";
import { toast } from "@/lib/toast";
import { showError } from "@/lib/toast-result";
import { cancelAccountDeletionAction } from "@/server/actions/account";

export function CancelAccountDeletion() {
  const t = useT();
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <div className="mt-8 flex flex-wrap gap-3">
      <Button
        size="lg"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const r = await cancelAccountDeletionAction();
            if (!r.ok) return void showError(r.error);
            toast.success(t("Ștergerea a fost anulată. Contul și obștile sunt din nou active."));
            router.push("/app");
            router.refresh();
          })
        }
      >
        {t("Anulează ștergerea și păstrează contul")}
      </Button>
      <Button
        size="lg"
        variant="outline"
        disabled={pending}
        onClick={() =>
          start(async () => {
            await authClient.signOut().catch(() => {});
            router.push("/");
          })
        }
      >
        {t("Ieși din cont")}
      </Button>
    </div>
  );
}
