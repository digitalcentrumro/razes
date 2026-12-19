"use client";
import { CopyIcon, KeyIcon, LinkSimpleIcon } from "@phosphor-icons/react";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/confirm";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useT } from "@/i18n/client";
import { toast } from "@/lib/toast";
import { showError } from "@/lib/toast-result";
import { temporaryPasswordAction } from "@/server/actions/password";

/** The invitation page on this installation, built from the address the person is using (works on a local network too). */
export const invitationUrl = (id: string) => `${window.location.origin}/invitatie/${id}`;

async function copy(text: string, done: string, failed: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast.success(done);
  } catch {
    toast.error(failed);
  }
}

/** A text the person copies and sends on (WhatsApp, SMS, email), shown whole so it can also be read out or typed. */
function CopyBox({ value, label }: { value: string; label: string }) {
  const t = useT();
  return (
    <div className="flex items-stretch gap-2">
      <input
        readOnly
        value={value}
        aria-label={label}
        onFocus={(e) => e.target.select()}
        className="h-11 min-w-0 flex-1 rounded-md border border-input bg-secondary/40 px-3 font-mono text-base"
      />
      <Button type="button" onClick={() => copy(value, t("Am copiat."), t("Nu am putut copia. Selectați textul și copiați-l manual."))}>
        <CopyIcon /> {t("Copiază")}
      </Button>
    </div>
  );
}

/** After an invitation: Răzeș sends nothing, so the inviter gets the link to pass on. */
export function InviteLinkDialog({ invite, onClose }: { invite: { id: string; email: string } | null; onClose: () => void }) {
  const t = useT();
  return (
    <Dialog open={!!invite} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-[36rem]">
        <DialogHeader>
          <DialogTitle>{t("Trimiteți linkul invitației")}</DialogTitle>
          <DialogDescription>
            {t(
              "Trimiteți acest link lui {email} pe WhatsApp, SMS sau email. Îl deschide, își face contul cu această adresă și intră în obște. Linkul este valabil 7 zile.",
              { email: invite?.email ?? "" },
            )}
          </DialogDescription>
        </DialogHeader>
        {invite && <CopyBox value={invitationUrl(invite.id)} label={t("Linkul invitației")} />}
        <DialogFooter>
          <Button onClick={onClose}>{t("Gata")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** The link of an invitation that is still waiting, to send it again. */
export function CopyInviteLink({ id }: { id: string }) {
  const t = useT();
  return (
    <Button
      size="sm"
      variant="ghost"
      onClick={() => copy(invitationUrl(id), t("Am copiat linkul invitației."), t("Nu am putut copia. Selectați textul și copiați-l manual."))}
    >
      <LinkSimpleIcon /> {t("Copiază linkul")}
    </Button>
  );
}

/** A colleague who forgot the password gets a temporary one, shown once; they choose their own at the next sign-in. */
export function TemporaryPasswordButton({ memberId, name }: { memberId: string; name: string }) {
  const t = useT();
  const [confirm, confirmDialog] = useConfirm();
  const [pending, start] = useTransition();
  const [password, setPassword] = useState<string | null>(null);
  return (
    <>
      <Button
        size="sm"
        variant="outline"
        disabled={pending}
        onClick={async () => {
          if (
            !(await confirm({
              title: t("Parolă temporară pentru {name}?", { name }),
              description: t("Parola de acum nu va mai merge și {name} va fi deconectat peste tot. La prima intrare își alege o parolă nouă.", { name }),
              confirmLabel: t("Dă o parolă temporară"),
            }))
          )
            return;
          start(async () => {
            const r = await temporaryPasswordAction(memberId);
            if (!r.ok) return void showError(r.error);
            setPassword(r.data.password);
          });
        }}
      >
        <KeyIcon /> {t("Parolă temporară")}
      </Button>
      {confirmDialog}
      <Dialog open={!!password} onOpenChange={(o) => !o && setPassword(null)}>
        <DialogContent className="sm:max-w-[34rem]">
          <DialogHeader>
            <DialogTitle>{t("Parola temporară a lui {name}", { name })}</DialogTitle>
            <DialogDescription>
              {t("Spuneți-i parola sau trimiteți-i-o. O vedeți doar acum: după ce închideți fereastra, nu mai poate fi afișată.")}
            </DialogDescription>
          </DialogHeader>
          {password && <CopyBox value={password} label={t("Parola temporară")} />}
          <DialogFooter>
            <Button onClick={() => setPassword(null)}>{t("Gata")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
