"use client";
import { DotsThreeIcon, PencilSimpleIcon, PlusIcon, StopCircleIcon, TrashIcon } from "@phosphor-icons/react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { ConfirmAction } from "@/components/app/confirm-action";
import { Field } from "@/components/registry/add-members";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Label } from "@/components/ui/label";
import { SuggestInput } from "@/components/ui/suggest-input";
import { useLocale, useT } from "@/i18n/client";
import { mandateRoleLabel } from "@/i18n/ro";
import { plural } from "@/i18n/translate";
import { MANDATE_ROLES, type MandateRole, type MandateState } from "@/lib/domain/governance";
import { fmtDate, todayIso } from "@/lib/format";
import { toast } from "@/lib/toast";
import { showError } from "@/lib/toast-result";
import { cn } from "@/lib/utils";
import { deleteMandateAction, endMandateAction, saveMandateAction } from "@/server/actions/governance";

export type MandateRow = {
  id: string;
  role: string;
  roleTitle: string | null;
  personName: string;
  commonerId: string | null;
  registryNo: number | null;
  startDate: string;
  endDate: string | null;
  electedBy: string | null;
  endedOn: string | null;
  endReason: string | null;
  state: MandateState;
  daysLeft: number | null;
};
export type MemberOption = { id: string; name: string; registryNo: number };

const selectCls = "h-11 w-full rounded-md border border-input bg-background px-2 text-[1rem]";

/** The state as a small coloured label: "expiră în 23 de zile", "mandat expirat", "în funcție", "din 12.05.2027". */
export function MandateBadge({
  m,
  replaced,
}: {
  m: Pick<MandateRow, "state" | "daysLeft" | "startDate" | "endDate" | "endedOn">;
  /** The term is over and someone was elected after it: a normal end, not an alarm. */
  replaced?: boolean;
}) {
  const t = useT();
  const locale = useLocale();
  const [cls, text] =
    m.state === "expiring"
      ? [
          "bg-warning-soft text-[oklch(0.48_0.11_65)]",
          m.daysLeft === 0 ? t("ultima zi de mandat") : plural(locale, m.daysLeft ?? 0, "expiră mâine", "expiră în {n} zile", "expiră în {n} de zile"),
        ]
      : m.state === "expired" && replaced
        ? ["bg-muted text-muted-foreground", t("încheiat la {date}", { date: fmtDate(m.endDate ?? "", locale) })]
        : m.state === "expired"
          ? ["bg-destructive/10 text-destructive", t("mandat expirat")]
          : m.state === "future"
            ? ["bg-secondary text-muted-foreground", t("din {date}", { date: fmtDate(m.startDate, locale) })]
            : m.state === "ended"
              ? ["bg-muted text-muted-foreground", t("încheiat la {date}", { date: fmtDate(m.endedOn ?? "", locale) })]
              : ["bg-brand-soft text-brand", t("în funcție")];
  return <span className={cn("w-fit rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap", cls)}>{text}</span>;
}

/** "Adaugă un mandat" button + dialog; also used (with `mandate`) to correct one. */
export function MandateDialog({
  members,
  mandate,
  open: openProp,
  onOpenChange,
  defaultOpen,
}: {
  members: MemberOption[];
  mandate?: MandateRow;
  open?: boolean;
  onOpenChange?: (o: boolean) => void;
  defaultOpen?: boolean;
}) {
  const t = useT();
  const router = useRouter();
  const [ownOpen, setOwnOpen] = useState(!!defaultOpen);
  const open = openProp ?? ownOpen;
  const setOpen = (o: boolean) => {
    (onOpenChange ?? setOwnOpen)(o);
    // Opened from the command palette (?nou=1): closing must not reopen it on the next refresh.
    if (!o && typeof window !== "undefined") {
      const url = new URL(window.location.href);
      if (url.searchParams.has("nou")) router.replace(url.pathname);
    }
  };
  const [pending, start] = useTransition();
  const empty = {
    role: "president" as MandateRole,
    roleTitle: "",
    personName: "",
    commonerId: "",
    startDate: "",
    endDate: "",
    noTerm: false,
    electedBy: "",
  };
  const fromRow = (m: MandateRow) => ({
    role: m.role as MandateRole,
    roleTitle: m.roleTitle ?? "",
    personName: m.personName,
    commonerId: m.commonerId ?? "",
    startDate: m.startDate,
    endDate: m.endDate ?? "",
    noTerm: !m.endDate,
    electedBy: m.electedBy ?? "",
  });
  const [v, setV] = useState(mandate ? fromRow(mandate) : empty);
  const listId = `members-${mandate?.id ?? "new"}`;
  function pickName(name: string) {
    // Typing a member's name exactly as in the register links the mandate to that member.
    const match = members.find((m) => m.name === name);
    setV((x) => ({ ...x, personName: name, commonerId: match?.id ?? "" }));
  }
  return (
    <>
      {!mandate && openProp === undefined && (
        <Button onClick={() => setOpen(true)}>
          <PlusIcon /> {t("Adaugă un mandat")}
        </Button>
      )}
      <Dialog
        open={open}
        onOpenChange={(o) => {
          setOpen(o);
          if (o) setV(mandate ? fromRow(mandate) : empty);
        }}
      >
        <DialogContent className="sm:max-w-[38rem]">
          <DialogHeader>
            <DialogTitle>{mandate ? t("Modifică mandatul") : t("Adaugă un mandat")}</DialogTitle>
            <DialogDescription>
              {t("Treceți persoana așa cum apare în hotărârea adunării generale care a ales-o, cu începutul și sfârșitul mandatului din statut.")}
            </DialogDescription>
          </DialogHeader>
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              start(async () => {
                const r = await saveMandateAction({
                  id: mandate?.id ?? null,
                  role: v.role,
                  roleTitle: v.roleTitle,
                  personName: v.personName,
                  commonerId: v.commonerId || null,
                  startDate: v.startDate,
                  endDate: v.noTerm ? null : v.endDate || null,
                  electedBy: v.electedBy,
                });
                if (!r.ok) return void showError(r.error);
                toast.success(mandate ? t("Mandatul a fost modificat.") : t("Mandatul a fost adăugat."));
                setOpen(false);
                router.refresh();
              });
            }}
          >
            <div className="grid grid-cols-2 gap-3 mobile:grid-cols-1">
              <div className="space-y-1.5">
                <Label htmlFor={`role-${listId}`}>{t("Funcția")}</Label>
                <select id={`role-${listId}`} value={v.role} onChange={(e) => setV({ ...v, role: e.target.value as MandateRole })} className={selectCls}>
                  {MANDATE_ROLES.map((r) => (
                    <option key={r} value={r}>
                      {t(mandateRoleLabel[r])}
                    </option>
                  ))}
                </select>
              </div>
              {v.role === "other" && (
                <Field
                  label={t("Denumirea funcției")}
                  id={`rt-${listId}`}
                  required
                  value={v.roleTitle}
                  onChange={(x) => setV({ ...v, roleTitle: x })}
                  placeholder={t("ex. Casier")}
                />
              )}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={`p-${listId}`}>{t("Persoana")}</Label>
              <SuggestInput
                id={`p-${listId}`}
                required
                minLength={2}
                value={v.personName}
                onChange={pickName}
                suggestions={members.map((m) => ({ value: m.name, hint: t("nr. {n}", { n: m.registryNo }) }))}
                placeholder={t("Numele și prenumele")}
              />
              <p className="text-xs text-muted-foreground">
                {v.commonerId
                  ? t("Legat de membrul cu nr. {n} din registru.", { n: members.find((m) => m.id === v.commonerId)?.registryNo ?? "" })
                  : t("Alegeți din listă un membru al obștii sau scrieți numele unei persoane din afara registrului.")}
              </p>
            </div>
            <div className="grid grid-cols-2 gap-3 mobile:grid-cols-1">
              <Field
                label={t("Începutul mandatului")}
                id={`s-${listId}`}
                type="date"
                required
                value={v.startDate}
                onChange={(x) => setV({ ...v, startDate: x })}
              />
              <div className="space-y-1.5">
                <Label htmlFor={`e-${listId}`}>{t("Sfârșitul mandatului")}</Label>
                <input
                  id={`e-${listId}`}
                  type="date"
                  required={!v.noTerm}
                  disabled={v.noTerm}
                  value={v.noTerm ? "" : v.endDate}
                  min={v.startDate || undefined}
                  onChange={(e) => setV({ ...v, endDate: e.target.value })}
                  className="h-11 w-full rounded-md border border-input bg-background px-3 text-[1rem] disabled:opacity-50"
                />
                <label className="flex items-center gap-2 text-base text-muted-foreground">
                  <input type="checkbox" checked={v.noTerm} onChange={(e) => setV({ ...v, noTerm: e.target.checked })} className="size-4 accent-brand" />
                  {t("Fără termen în statut")}
                </label>
              </div>
            </div>
            <Field
              label={t("Ales prin (opțional)")}
              id={`a-${listId}`}
              value={v.electedBy}
              onChange={(x) => setV({ ...v, electedBy: x })}
              placeholder={t("ex. Hotărârea AGA din 16.03.2025, punctul 4")}
            />
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
                {t("Renunță")}
              </Button>
              <Button type="submit" disabled={pending}>
                {pending ? t("Se salvează…") : mandate ? t("Salvează") : t("Adaugă mandatul")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

/** Row menu: correct, end early (or undo the end), delete when entered by mistake. */
export function MandateActions({ m, members }: { m: MandateRow; members: MemberOption[] }) {
  const t = useT();
  const router = useRouter();
  const [edit, setEdit] = useState(false);
  const [end, setEnd] = useState(false);
  const [del, setDel] = useState(false);
  const [endedOn, setEndedOn] = useState("");
  const [reason, setReason] = useState("");
  const [pending, start] = useTransition();
  const finish = (r: { ok: boolean; error?: string }, ok: string) => {
    if (!r.ok) return void showError(r.error ?? "");
    toast.success(ok);
    router.refresh();
  };
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button variant="ghost" size="icon" aria-label={t("Acțiuni pentru mandatul lui {name}", { name: m.personName })} />}>
          <DotsThreeIcon weight="bold" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-60">
          <DropdownMenuItem onClick={() => setEdit(true)}>
            <PencilSimpleIcon /> {t("Modifică")}
          </DropdownMenuItem>
          {m.endedOn ? (
            <DropdownMenuItem
              onClick={() => start(async () => finish(await endMandateAction({ id: m.id, endedOn: null }), t("Mandatul este din nou în funcție.")))}
            >
              <StopCircleIcon /> {t("Anulează încheierea")}
            </DropdownMenuItem>
          ) : (
            <DropdownMenuItem
              onClick={() => {
                setEndedOn(todayIso());
                setReason("");
                setEnd(true);
              }}
            >
              <StopCircleIcon /> {t("Încheie mandatul înainte de termen")}
            </DropdownMenuItem>
          )}
          <DropdownMenuItem onClick={() => setDel(true)} className="text-destructive">
            <TrashIcon /> {t("Șterge (adăugat din greșeală)")}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {edit && <MandateDialog members={members} mandate={m} open={edit} onOpenChange={setEdit} />}
      <Dialog open={end} onOpenChange={setEnd}>
        <DialogContent className="sm:max-w-[32rem]">
          <DialogHeader>
            <DialogTitle>{t("Încheie mandatul înainte de termen")}</DialogTitle>
            <DialogDescription>
              {t("{name} nu mai deține funcția de la data aleasă. Mandatul rămâne în istoricul conducerii.", { name: m.personName })}
            </DialogDescription>
          </DialogHeader>
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              start(async () => {
                const r = await endMandateAction({ id: m.id, endedOn, endReason: reason });
                if (r.ok) setEnd(false);
                finish(r, t("Mandatul a fost încheiat."));
              });
            }}
          >
            <Field label={t("Data încheierii")} id={`end-${m.id}`} type="date" required value={endedOn} onChange={setEndedOn} />
            <Field
              label={t("Motivul (opțional)")}
              id={`why-${m.id}`}
              value={reason}
              onChange={setReason}
              placeholder={t("ex. demisie, revocare de către AGA, deces")}
            />
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setEnd(false)}>
                {t("Renunță")}
              </Button>
              <Button type="submit" disabled={pending}>
                {t("Încheie mandatul")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      <ConfirmAction
        open={del}
        onOpenChange={setDel}
        action={t("Șterge mandatul")}
        subject={t(
          "Ștergeți doar un mandat adăugat din greșeală. Un mandat care s-a terminat rămâne în istoric; pentru o demisie folosiți „Încheie mandatul”.",
        )}
        onConfirm={() => start(async () => finish(await deleteMandateAction(m.id), t("Mandatul a fost șters.")))}
      />
    </>
  );
}
