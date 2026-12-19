"use client";
import { PencilSimpleIcon } from "@phosphor-icons/react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Field } from "@/components/registry/add-members";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { useLocale, useT } from "@/i18n/client";
import { followStatusLabel } from "@/i18n/ro";
import { FOLLOW_STATUSES, type FollowStatus } from "@/lib/domain/governance";
import { fmtDate } from "@/lib/format";
import { toast } from "@/lib/toast";
import { showError } from "@/lib/toast-result";
import { cn } from "@/lib/utils";
import { setDecisionFollowAction } from "@/server/actions/governance";

export type DecisionRow = {
  id: string;
  position: number;
  title: string;
  status: FollowStatus;
  owner: string | null;
  due: string | null;
  note: string | null;
  overdue: boolean;
};

const tone: Record<FollowStatus, string> = {
  todo: "bg-warning-soft text-[oklch(0.48_0.11_65)] border-transparent",
  in_progress: "bg-secondary text-foreground border-transparent",
  done: "bg-brand-soft text-brand border-transparent",
};

/** One adopted decision: its status as three buttons, plus who, by when and a note (edited in a small dialog). */
export function Decision({ d, canEdit }: { d: DecisionRow; canEdit: boolean }) {
  const t = useT();
  const locale = useLocale();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [open, setOpen] = useState(false);
  const [v, setV] = useState({ owner: d.owner ?? "", due: d.due ?? "", note: d.note ?? "" });
  const save = (patch: Partial<{ status: FollowStatus; owner: string; due: string; note: string }>, ok: string, after?: () => void) =>
    start(async () => {
      const r = await setDecisionFollowAction({
        agendaItemId: d.id,
        status: patch.status ?? d.status,
        owner: patch.owner ?? d.owner ?? "",
        due: patch.due ?? d.due ?? "",
        note: patch.note ?? d.note ?? "",
      });
      if (!r.ok) return void showError(r.error);
      toast.success(ok);
      after?.();
      router.refresh();
    });
  return (
    <li className="grid gap-3 px-4 py-3.5 @min-[50rem]:grid-cols-[minmax(0,1fr)_auto] @min-[50rem]:items-start mobile:px-3">
      <div className="min-w-0">
        <div className="font-medium wrap-anywhere">
          <span className="tabular text-muted-foreground">{d.position}.</span> {d.title}
        </div>
        <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-base text-muted-foreground">
          {d.owner && <span>{t("Răspunde: {name}", { name: d.owner })}</span>}
          {d.due && (
            <span className={cn(d.overdue && "font-medium text-destructive")}>
              {d.overdue ? t("Termen depășit: {date}", { date: fmtDate(d.due, locale) }) : t("Termen: {date}", { date: fmtDate(d.due, locale) })}
            </span>
          )}
        </div>
        {d.note && <p className="mt-1 text-base wrap-anywhere">{d.note}</p>}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {canEdit ? (
          <>
            <div role="radiogroup" aria-label={t("Stadiul hotărârii")} className="inline-flex rounded-md border border-border p-0.5">
              {FOLLOW_STATUSES.map((s) => (
                <button
                  key={s}
                  type="button"
                  role="radio"
                  aria-checked={d.status === s}
                  disabled={pending}
                  onClick={() => d.status !== s && save({ status: s }, t("Stadiul a fost actualizat."))}
                  className={cn(
                    "min-h-9 rounded-[calc(var(--radius)-2px)] border px-3 text-base font-medium transition-colors",
                    d.status === s ? tone[s] : "border-transparent text-muted-foreground hover:text-foreground",
                  )}
                >
                  {t(followStatusLabel[s])}
                </button>
              ))}
            </div>
            <Button
              variant="ghost"
              size="icon"
              aria-label={t("Responsabil, termen și notă")}
              onClick={() => {
                setV({ owner: d.owner ?? "", due: d.due ?? "", note: d.note ?? "" });
                setOpen(true);
              }}
            >
              <PencilSimpleIcon />
            </Button>
          </>
        ) : (
          <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-medium", tone[d.status])}>{t(followStatusLabel[d.status])}</span>
        )}
      </div>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-[34rem]">
          <DialogHeader>
            <DialogTitle>{t("Cum se aplică hotărârea")}</DialogTitle>
            <DialogDescription className="wrap-anywhere">{d.title}</DialogDescription>
          </DialogHeader>
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              save(v, t("Hotărârea a fost actualizată."), () => setOpen(false));
            }}
          >
            <Field
              label={t("Cine răspunde")}
              id={`o-${d.id}`}
              value={v.owner}
              onChange={(x) => setV({ ...v, owner: x })}
              placeholder={t("ex. Președintele consiliului")}
            />
            <Field label={t("Termen")} id={`d-${d.id}`} type="date" value={v.due} onChange={(x) => setV({ ...v, due: x })} />
            <div className="space-y-1.5">
              <Label htmlFor={`n-${d.id}`}>{t("Notă")}</Label>
              <textarea
                id={`n-${d.id}`}
                rows={3}
                maxLength={600}
                value={v.note}
                onChange={(e) => setV({ ...v, note: e.target.value })}
                placeholder={t("ex. Contractul cu ocolul a fost semnat pe 12 mai.")}
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-[1rem]"
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
                {t("Renunță")}
              </Button>
              <Button type="submit" disabled={pending}>
                {t("Salvează")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </li>
  );
}
