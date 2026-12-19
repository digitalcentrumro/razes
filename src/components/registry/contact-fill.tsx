"use client";
import { PencilSimpleIcon } from "@phosphor-icons/react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Field } from "@/components/registry/add-members";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { LocalityPicker } from "@/components/ui/place-picker";
import { useT } from "@/i18n/client";
import { toast } from "@/lib/toast";
import { showError } from "@/lib/toast-result";
import { updateContactAction } from "@/server/actions/registry";

/** "Completează": fill a member's locality, address and phone in place, from the missing-contact report. */
export function ContactFill({ m }: { m: { id: string; fullName: string; locality: string | null; address: string | null; phone: string | null } }) {
  const t = useT();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const initial = () => ({ locality: m.locality ?? "", address: m.address ?? "", phone: m.phone ?? "" });
  const [v, setV] = useState(initial);
  return (
    <>
      <Button
        size="sm"
        variant="outline"
        className="mobile:size-10 mobile:px-0"
        onClick={() => {
          setV(initial());
          setOpen(true);
        }}
        aria-label={t("Completează datele de contact pentru {name}", { name: m.fullName })}
      >
        <PencilSimpleIcon /> <span className="mobile:sr-only">{t("Completează")}</span>
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-[30rem]">
          <DialogHeader>
            <DialogTitle>{t("Date de contact: {name}", { name: m.fullName })}</DialogTitle>
            <DialogDescription>{t("Pentru convocarea prin poștă sau la telefon. Restul datelor membrului rămân neschimbate.")}</DialogDescription>
          </DialogHeader>
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              start(async () => {
                const r = await updateContactAction({ id: m.id, ...v });
                if (!r.ok) return void showError(r.error);
                toast.success(t("Am salvat datele de contact ale lui {name}.", { name: m.fullName }));
                setOpen(false);
                router.refresh();
              });
            }}
          >
            <LocalityPicker id={`cf-l-${m.id}`} label={t("Localitate")} value={v.locality} onChange={(x) => setV({ ...v, locality: x })} />
            <Field
              label={t("Adresă")}
              id={`cf-a-${m.id}`}
              value={v.address}
              onChange={(x) => setV({ ...v, address: x })}
              placeholder={t("ex. Str. Principală nr. 12")}
            />
            <Field label={t("Telefon")} id={`cf-p-${m.id}`} type="tel" value={v.phone} onChange={(x) => setV({ ...v, phone: x })} placeholder="07xx xxx xxx" />
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
                {t("Renunță")}
              </Button>
              <Button type="submit" disabled={pending}>
                {pending ? t("Se salvează…") : t("Salvează")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
