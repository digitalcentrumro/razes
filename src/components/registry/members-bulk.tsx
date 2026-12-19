"use client";
import { CheckCircleIcon, CopyIcon, TrashIcon, WarningCircleIcon } from "@phosphor-icons/react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useLocale, useT } from "@/i18n/client";
import { i18nKey, statusLabel } from "@/i18n/ro";
import { formatShare } from "@/lib/domain/shares";
import { fmtDate } from "@/lib/format";
import { toast } from "@/lib/toast";
import { showError } from "@/lib/toast-result";
import { cn } from "@/lib/utils";
import { findDuplicatesAction, removeMembersAction } from "@/server/actions/registry";

export type BulkMember = { id: string; registryNo: number; fullName: string; units: number };

/** Reasons offered when members are taken out of the register; the text goes into the register's change. */
const REASONS = [i18nKey("Înscriși greșit"), i18nKey("Import greșit"), i18nKey("Duplicate (înscriși de două ori)")];

/**
 * Confirms taking the chosen members out of the register: one correction takes back their shares, then they are
 * archived. Shows what changes (count, shares), why it is safe (undo from the register's changes) and asks for a reason.
 */
export function RemoveMembersDialog({
  open,
  onOpenChange,
  members,
  unit,
  decimals,
  egalitarian,
  defaultReason = REASONS[0],
  onDone,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  members: BulkMember[];
  unit: string;
  decimals: number;
  egalitarian: boolean;
  defaultReason?: string;
  onDone?: () => void;
}) {
  const t = useT();
  const locale = useLocale();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [reason, setReason] = useState(defaultReason);
  const [other, setOther] = useState("");
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new opening starts from the suggested reason
  useEffect(() => {
    if (open) {
      setReason(defaultReason);
      setOther("");
    }
  }, [open]);
  const units = members.reduce((a, m) => a + m.units, 0);
  const text = reason === "other" ? other.trim() : t(reason);

  function confirm() {
    start(async () => {
      const r = await removeMembersAction({ ids: members.map((m) => m.id), reason: text });
      if (!r.ok) return void showError(r.error);
      const { removed, skipped } = r.data;
      if (removed > 0) toast.success(t("Am scos {n} membri din registru.", { n: removed }));
      if (skipped.length)
        toast.warning(
          t("{n} membri nu au fost scoși, pentru că au moșteniri, transferuri sau corecții în registru: {names}. Pentru ei folosiți pagina membrului.", {
            n: skipped.length,
            names: skipped
              .slice(0, 5)
              .map((s) => `${s.registryNo}. ${s.fullName}`)
              .join(", "),
          }),
          { duration: 12000 },
        );
      onOpenChange(false);
      onDone?.();
      router.refresh();
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[38rem]">
        <DialogHeader>
          <DialogTitle>{t("Scoateți {n} membri din registru?", { n: members.length })}</DialogTitle>
          <DialogDescription>{t("Pentru membrii înscriși din greșeală: un import greșit sau o persoană înscrisă de două ori.")}</DialogDescription>
        </DialogHeader>
        <ul className="max-h-40 overflow-y-auto rounded-md border border-border text-base">
          {members.slice(0, 100).map((m) => (
            <li key={m.id} className="flex gap-3 border-b border-border px-3 py-1.5 last:border-0">
              <span className="w-10 shrink-0 text-right tabular text-muted-foreground">{m.registryNo}</span>
              <span className="min-w-0 flex-1 truncate">{m.fullName}</span>
              {!egalitarian && (
                <span className="tabular text-muted-foreground">
                  {formatShare(m.units, decimals, locale)} {unit}
                </span>
              )}
            </li>
          ))}
          {members.length > 100 && <li className="px-3 py-1.5 text-muted-foreground">{t("și încă {n}", { n: members.length - 100 })}</li>}
        </ul>
        <ul className="list-disc space-y-1 pl-5 text-base text-muted-foreground">
          {!egalitarian && units > 0 && (
            <li>
              {t("Cotele lor ({value} {unit}) se scad din totalul obștii, iar procentele celorlalți se recalculează.", {
                value: formatShare(units, decimals, locale),
                unit,
              })}
            </li>
          )}
          <li>{t("Scoaterea apare în schimbările din registru, cu motivul de mai jos, și se poate anula de acolo; membrii revin atunci în listă.")}</li>
          <li>{t("Nu se șterge nimic definitiv: membrii trec la arhivă, unde pot fi și anonimizați.")}</li>
          <li>{t("Membrii cu moșteniri, transferuri sau corecții în registru nu se scot de aici, ci din pagina fiecăruia.")}</li>
        </ul>
        <div className="space-y-1.5">
          <Label htmlFor="rm-reason">{t("Motivul")}</Label>
          <select
            id="rm-reason"
            className="h-10 w-full rounded-md border border-input bg-background px-2 text-base"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          >
            {REASONS.map((r) => (
              <option key={r} value={r}>
                {t(r)}
              </option>
            ))}
            <option value="other">{t("Alt motiv…")}</option>
          </select>
          {reason === "other" && <Input aria-label={t("Alt motiv")} value={other} onChange={(e) => setOther(e.target.value)} maxLength={200} autoFocus />}
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            {t("Renunță")}
          </Button>
          <Button variant="destructive" onClick={confirm} disabled={pending || text.length < 3}>
            <TrashIcon /> {pending ? t("Se scot…") : t("Scoate {n} din registru", { n: members.length })}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

type DupMember = {
  id: string;
  registryNo: number;
  fullName: string;
  locality: string | null;
  address: string | null;
  phone: string | null;
  email: string | null;
  birthDate: string | null;
  status: string;
  units: number;
};

/** "Verifică duplicatele": lists the members that look like the same person and lets the user take out the extra entries. */
export function DuplicatesButton({ unit, decimals, egalitarian }: { unit: string; decimals: number; egalitarian: boolean }) {
  const t = useT();
  const locale = useLocale();
  const [open, setOpen] = useState(false);
  const [loading, startLoading] = useTransition();
  const [groups, setGroups] = useState<{ identical: boolean; members: DupMember[] }[] | null>(null);
  const [chosen, setChosen] = useState<Set<string>>(() => new Set());
  const [confirming, setConfirming] = useState(false);

  function check() {
    setOpen(true);
    setGroups(null);
    startLoading(async () => {
      const r = await findDuplicatesAction();
      if (!r.ok) {
        setOpen(false);
        return void showError(r.error);
      }
      setGroups(r.data);
      // Suggested: keep the first entry of each group (lowest number); take out the others only when they are identical.
      setChosen(new Set(r.data.filter((g) => g.identical).flatMap((g) => g.members.slice(1).map((m) => m.id))));
    });
  }

  const extra = groups ? groups.reduce((a, g) => a + g.members.length - 1, 0) : 0;
  const picked = useMemo(() => (groups ?? []).flatMap((g) => g.members).filter((m) => chosen.has(m.id)), [groups, chosen]);
  const toggle = (id: string) =>
    setChosen((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  return (
    <>
      <Button variant="outline" size="sm" onClick={check} className="mobile:hidden">
        <CopyIcon /> {t("Verifică duplicatele")}
      </Button>
      <Dialog open={open && !confirming} onOpenChange={setOpen}>
        <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-[52rem]">
          <DialogHeader>
            <DialogTitle>{t("Verificarea duplicatelor")}</DialogTitle>
            <DialogDescription>
              {t(
                "Răzeș caută membrii cu același nume (indiferent de diacritice sau de ordinea numelui) din aceeași localitate. Dacă au date de naștere, telefoane sau emailuri diferite, sunt considerați persoane diferite.",
              )}
            </DialogDescription>
          </DialogHeader>
          {loading || !groups ? (
            <p className="py-6 text-center text-muted-foreground">{t("Se verifică lista…")}</p>
          ) : groups.length === 0 ? (
            <p className="flex items-center gap-2 py-6 text-brand">
              <CheckCircleIcon className="size-5" weight="fill" /> {t("Nu am găsit duplicate în registru.")}
            </p>
          ) : (
            <>
              <p className="flex items-start gap-2 text-base">
                <WarningCircleIcon className="mt-0.5 size-5 shrink-0 text-[oklch(0.55_0.13_65)]" weight="fill" />
                <span>
                  {t(
                    "Am găsit {n} înscrieri care par duplicate, în {g} grupuri. În fiecare grup păstrăm prima înscriere (numărul cel mai mic). Am bifat dinainte doar înscrierile identice în toate coloanele; celelalte verificați-le: pot fi și persoane diferite cu același nume.",
                    { n: extra, g: groups.length },
                  )}
                </span>
              </p>
              <div className="space-y-3">
                {groups.map((g) => (
                  <div key={g.members[0].id} className="rounded-lg border border-border">
                    <div className={cn("border-b border-border px-3 py-1.5 text-xs font-medium", g.identical ? "text-destructive" : "text-muted-foreground")}>
                      {g.identical ? t("Identice în toate coloanele") : t("Același nume și localitate: verificați")}
                    </div>
                    <table className="w-full table-fixed text-base">
                      <tbody>
                        {g.members.map((m, i) => (
                          <tr key={m.id} className="border-b border-border last:border-0">
                            <td className="w-20 px-3 py-1.5">
                              {i === 0 ? (
                                <span className="text-xs text-muted-foreground">{t("păstrat")}</span>
                              ) : (
                                <input
                                  type="checkbox"
                                  aria-label={t("Scoate nr. {n}", { n: m.registryNo })}
                                  className="size-4 accent-[var(--destructive)]"
                                  checked={chosen.has(m.id)}
                                  onChange={() => toggle(m.id)}
                                />
                              )}
                            </td>
                            <td className="w-12 px-2 py-1.5 text-right tabular text-muted-foreground">{m.registryNo}</td>
                            <td className="w-[26%] truncate px-2 py-1.5 font-medium">{m.fullName}</td>
                            <td className="w-[16%] truncate px-2 py-1.5 text-muted-foreground">{m.locality ?? "—"}</td>
                            <td className="w-[16%] px-2 py-1.5 tabular text-muted-foreground">
                              {egalitarian ? (m.birthDate ? fmtDate(m.birthDate, locale) : "—") : `${formatShare(m.units, decimals, locale)} ${unit}`}
                            </td>
                            <td className="w-[13%] truncate px-2 py-1.5 text-muted-foreground">{t(statusLabel[m.status] ?? m.status)}</td>
                            <td className="truncate px-2 py-1.5 text-xs text-muted-foreground">{[m.phone, m.email].filter(Boolean).join(" · ")}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ))}
              </div>
            </>
          )}
          <DialogFooter>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              {t("Închide")}
            </Button>
            {groups && groups.length > 0 && (
              <Button variant="destructive" disabled={picked.length === 0} onClick={() => setConfirming(true)}>
                <TrashIcon /> {t("Scoate {n} din registru", { n: picked.length })}
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <RemoveMembersDialog
        open={confirming}
        onOpenChange={setConfirming}
        members={picked}
        unit={unit}
        decimals={decimals}
        egalitarian={egalitarian}
        defaultReason="Duplicate (înscriși de două ori)"
        onDone={() => setOpen(false)}
      />
    </>
  );
}
