"use client";
import { ArrowCounterClockwiseIcon, DownloadSimpleIcon, TrashIcon, WarningIcon } from "@phosphor-icons/react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Field } from "@/components/registry/add-members";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useLocale, useT } from "@/i18n/client";
import { fmtDateLong } from "@/lib/format";
import { toast } from "@/lib/toast";
import { showError } from "@/lib/toast-result";
import { cancelCommonsDeletionAction, scheduleCommonsDeletionAction, switchOrgAction } from "@/server/actions/account";

/** Settings → Date și cont, owner only: schedule the commons for deletion (30 days to change your mind). */
export function DeleteCommonsSection({ orgName }: { orgName: string }) {
  const t = useT();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [exported, setExported] = useState(false);
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [pending, start] = useTransition();
  return (
    <section className="rounded-lg border border-destructive/30 p-5">
      <h2 className="text-section font-semibold">{t("Șterge obștea")}</h2>
      <p className="mt-1 max-w-[42rem] text-base text-muted-foreground">
        {t(
          "Obștea „{name}” dispare imediat pentru toată echipa. Registrul, adunările și împărțirile se șterg definitiv după 30 de zile; până atunci poți anula ștergerea de aici.",
          { name: orgName },
        )}
      </p>
      <Button variant="destructive" className="mt-4" onClick={() => setOpen(true)}>
        <TrashIcon /> {t("Șterge obștea")}
      </Button>
      <Dialog
        open={open}
        onOpenChange={(o) => {
          setOpen(o);
          if (!o) {
            setName("");
            setPassword("");
          }
        }}
      >
        <DialogContent className="sm:max-w-[34rem]">
          <DialogHeader>
            <DialogTitle>{t("Ștergi obștea „{name}”?", { name: orgName })}</DialogTitle>
            <DialogDescription>{t("Datele obștii sunt ale ei. Descarcă-le întâi, ca să le ai și după ștergere.")}</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="rounded-lg border border-border bg-secondary/50 p-4">
              <div className="text-base font-medium">{t("Pasul 1. Descarcă toate datele")}</div>
              <p className="mt-0.5 text-[0.8571rem] text-muted-foreground">
                {t("O arhivă ZIP cu registrul în Excel, schimbările, adunările, împărțirile, documentele scanate și un fișier pentru alte programe.")}
              </p>
              <Button variant={exported ? "outline" : "default"} className="mt-3" render={<a href="/api/export" onClick={() => setExported(true)} />}>
                <DownloadSimpleIcon /> {exported ? t("Descărcat. Descarcă din nou") : t("Descarcă toate datele (ZIP)")}
              </Button>
            </div>
            <div className="space-y-3">
              <div className="text-base font-medium">{t("Pasul 2. Confirmă")}</div>
              <Field label={t("Scrie numele obștii: {name}", { name: orgName })} id="dc-name" value={name} onChange={setName} />
              <Field label={t("Parola ta")} id="dc-pw" type="password" value={password} onChange={setPassword} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              {t("Renunță")}
            </Button>
            <Button
              variant="destructive"
              disabled={pending || name.trim() !== orgName.trim() || !password}
              onClick={() =>
                start(async () => {
                  const r = await scheduleCommonsDeletionAction({ name, password });
                  if (!r.ok) return void showError(r.error);
                  setOpen(false);
                  router.refresh();
                })
              }
            >
              {t("Șterge obștea")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}

/**
 * Takes the place of the commons pages while the open commons waits to be purged; the app's frame stays around it. The
 * owner can cancel; everyone can switch to another commons they belong to or add a new one.
 */
export function DeletionNotice({
  orgName,
  date,
  isOwner,
  otherOrgs,
}: {
  orgName: string;
  date: string;
  isOwner: boolean;
  otherOrgs: { id: string; name: string }[];
}) {
  const t = useT();
  const locale = useLocale();
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <div className="flex justify-center pt-[6vh] mobile:pt-2">
      <div className="w-full max-w-[36rem] rounded-xl border border-border bg-card p-8 mobile:p-5">
        <WarningIcon className="size-8 text-warning" weight="fill" />
        {isOwner ? (
          <>
            <h1 className="mt-4 text-[1.7143rem] leading-tight font-semibold">
              {t("Obștea va fi ștearsă definitiv pe {date}", { date: fmtDateLong(date, locale) })}
            </h1>
            <p className="mt-2 text-muted-foreground">
              {t("„{name}” nu mai este vizibilă pentru echipă. Până la data de mai sus poți anula ștergerea și totul revine exact cum era.", { name: orgName })}
            </p>
            <Button
              className="mt-6 h-10"
              disabled={pending}
              onClick={() =>
                start(async () => {
                  const r = await cancelCommonsDeletionAction();
                  if (!r.ok) return void showError(r.error);
                  toast.success(t("Am anulat ștergerea. Obștea este din nou disponibilă."));
                  router.refresh();
                })
              }
            >
              <ArrowCounterClockwiseIcon /> {t("Anulează ștergerea")}
            </Button>
          </>
        ) : (
          <>
            <h1 className="mt-4 text-[1.7143rem] leading-tight font-semibold">{t("Această obște nu mai este disponibilă")}</h1>
            <p className="mt-2 text-muted-foreground">
              {t("Proprietarul a cerut ștergerea obștii „{name}”. Dacă e o greșeală, vorbește cu el.", { name: orgName })}
            </p>
          </>
        )}
        {otherOrgs.length > 0 && (
          <div className="mt-8 border-t border-border pt-5">
            <div className="mb-2 text-base text-muted-foreground">{t("Alege altă obște")}</div>
            <div className="flex flex-wrap gap-2">
              {otherOrgs.map((o) => (
                <Button
                  key={o.id}
                  variant="outline"
                  disabled={pending}
                  onClick={() =>
                    start(async () => {
                      const r = await switchOrgAction(o.id);
                      if (!r.ok) return void showError(r.error);
                      router.refresh();
                    })
                  }
                >
                  {o.name}
                </Button>
              ))}
            </div>
          </div>
        )}
        <Button variant="ghost" className="mt-6" render={<a href="/app/start" />}>
          {t("Creează o obște nouă")}
        </Button>
      </div>
    </div>
  );
}
