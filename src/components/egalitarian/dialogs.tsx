"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { Field } from "@/components/registry/add-members";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useT } from "@/i18n/client";
import { removalReasonLabel } from "@/i18n/ro";
import { todayIso } from "@/lib/format";
import { toast } from "@/lib/toast";
import { showError } from "@/lib/toast-result";
import { admitAction, removeAction } from "@/server/actions/egalitarian";

type Person = { id: string; fullName: string };
type Reason = "death" | "renounce" | "other";

/** Takes one member off the owners' table: death (with the death certificate), renunciation or another reason. */
export function RemovalDialog({
  open,
  onOpenChange,
  member,
  defaultReason = "death",
  onDone,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  member: Person | null;
  defaultReason?: Reason;
  onDone?: () => void;
}) {
  const t = useT();
  const router = useRouter();
  const [pending, start] = useTransition();
  const blank = () => ({ reason: defaultReason, deathDate: "", effectiveDate: todayIso(), docNumber: "", docIssuer: "", docDate: "", notes: "" });
  const [v, setV] = useState(blank);
  // biome-ignore lint/correctness/useExhaustiveDependencies: reset the form each time the dialog opens
  useEffect(() => {
    if (open) setV(blank());
  }, [open]);
  const death = v.reason === "death";

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!member) return;
    start(async () => {
      const r = await removeAction({
        id: member.id,
        reason: v.reason,
        deathDate: death ? v.deathDate || null : null,
        effectiveDate: v.effectiveDate,
        doc: { docNumber: v.docNumber || null, docIssuer: v.docIssuer || null, docDate: v.docDate || null, notes: v.notes || null },
      });
      if (!r.ok) return void showError(r.error);
      toast.success(t("{name} a fost scos de pe tabel.", { name: member.fullName }));
      onOpenChange(false);
      onDone?.();
      router.refresh();
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[40rem]">
        <DialogHeader>
          <DialogTitle>{death ? t("Înregistrează decesul") : t("Ieșire de pe tabel")}</DialogTitle>
          <DialogDescription>
            {member
              ? t("{name} iese de pe tabelul proprietarilor. Dreptul nu se moștenește: numărul celor de pe tabel scade cu unu.", { name: member.fullName })
              : ""}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="rm-reason">{t("Motivul")}</Label>
            <select
              id="rm-reason"
              value={v.reason}
              onChange={(e) => setV({ ...v, reason: e.target.value as Reason })}
              className="h-11 w-full rounded-md border border-input bg-background px-2 text-[1rem]"
            >
              {Object.entries(removalReasonLabel).map(([k, l]) => (
                <option key={k} value={k}>
                  {t(l)}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3 mobile:grid-cols-1">
            {death && <Field label={t("Data decesului")} id="rm-dd" type="date" value={v.deathDate} onChange={(x) => setV({ ...v, deathDate: x })} />}
            <Field
              label={t("Data intrării în vigoare")}
              id="rm-ed"
              type="date"
              required
              value={v.effectiveDate}
              onChange={(x) => setV({ ...v, effectiveDate: x })}
            />
            <Field
              label={death ? t("Nr. certificat de deces") : t("Nr. act")}
              id="rm-dn"
              required={death}
              value={v.docNumber}
              onChange={(x) => setV({ ...v, docNumber: x })}
            />
            <Field label={t("Data actului")} id="rm-dt" type="date" value={v.docDate} onChange={(x) => setV({ ...v, docDate: x })} />
          </div>
          <Field
            label={death ? t("Emis de (primăria / starea civilă)") : t("Emitent")}
            id="rm-di"
            value={v.docIssuer}
            onChange={(x) => setV({ ...v, docIssuer: x })}
          />
          <div className="space-y-1.5">
            <Label htmlFor="rm-no">{v.reason === "other" ? t("Note (obligatoriu fără act)") : t("Note")}</Label>
            <Textarea id="rm-no" value={v.notes} onChange={(e) => setV({ ...v, notes: e.target.value })} className="min-h-8" />
          </div>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              {t("Renunță")}
            </Button>
            <Button type="submit" disabled={pending || !member}>
              {pending ? t("Se înregistrează…") : death ? t("Înregistrează decesul") : t("Scoate de pe tabel")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Puts one or more people who turned 18 on the owners' table, usually on the basis of the general assembly's decision. */
export function AdmitDialog({
  open,
  onOpenChange,
  people,
  onDone,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  people: Person[];
  onDone?: () => void;
}) {
  const t = useT();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [v, setV] = useState({ effectiveDate: todayIso(), docNumber: "", docDate: "", notes: "" });

  function submit(e: React.FormEvent) {
    e.preventDefault();
    start(async () => {
      const r = await admitAction({
        ids: people.map((p) => p.id),
        effectiveDate: v.effectiveDate,
        doc: { docNumber: v.docNumber || null, docDate: v.docDate || null, notes: v.notes || null },
      });
      if (!r.ok) return void showError(r.error);
      toast.success(
        people.length === 1 ? t("{name} a intrat pe tabel.", { name: people[0].fullName }) : t("Au intrat pe tabel {n} membri.", { n: people.length }),
      );
      onOpenChange(false);
      onDone?.();
      router.refresh();
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[37.1429rem]">
        <DialogHeader>
          <DialogTitle>
            {people.length === 1 ? t("Înscrie pe tabel: {name}", { name: people[0].fullName }) : t("Înscrie pe tabel {n} membri", { n: people.length })}
          </DialogTitle>
          <DialogDescription>
            {t("Fiecare primește un drept egal de la data intrării în vigoare. Trece hotărârea adunării generale care a aprobat intrarea.")}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-3">
          <div className="grid grid-cols-2 gap-3 mobile:grid-cols-1">
            <Field
              label={t("Data intrării în vigoare")}
              id="ad-ed"
              type="date"
              required
              value={v.effectiveDate}
              onChange={(x) => setV({ ...v, effectiveDate: x })}
            />
            <Field label={t("Nr. hotărârii AGA")} id="ad-dn" value={v.docNumber} onChange={(x) => setV({ ...v, docNumber: x })} />
            <Field label={t("Data hotărârii")} id="ad-dt" type="date" value={v.docDate} onChange={(x) => setV({ ...v, docDate: x })} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="ad-no">{t("Note")}</Label>
            <Textarea id="ad-no" value={v.notes} onChange={(e) => setV({ ...v, notes: e.target.value })} className="min-h-8" />
          </div>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              {t("Renunță")}
            </Button>
            <Button type="submit" disabled={pending || people.length === 0}>
              {pending ? t("Se înregistrează…") : t("Înscrie pe tabel")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
