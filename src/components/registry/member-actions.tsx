"use client";
import {
  ArchiveIcon,
  ArrowsLeftRightIcon,
  DotsThreeIcon,
  PencilSimpleIcon,
  ScalesIcon,
  ScrollIcon,
  SignOutIcon,
  UserMinusIcon,
  UserPlusIcon,
} from "@phosphor-icons/react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { ConfirmAction } from "@/components/app/confirm-action";
import { AdmitDialog, RemovalDialog } from "@/components/egalitarian/dialogs";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Label } from "@/components/ui/label";
import { LocalityPicker } from "@/components/ui/place-picker";
import { Textarea } from "@/components/ui/textarea";
import { useT } from "@/i18n/client";
import { statusLabel } from "@/i18n/ro";
import { toast } from "@/lib/toast";
import { showError } from "@/lib/toast-result";
import { anonymizeMemberAction, archiveMemberAction, updateMemberAction } from "@/server/actions/registry";
import { Field } from "./add-members";

type M = {
  id: string;
  fullName: string;
  locality: string | null;
  address: string | null;
  phone: string | null;
  email: string | null;
  status: string;
  deathDate: string | null;
  notes: string | null;
  units: number;
  archived: boolean;
  birthDate?: string | null;
};

/**
 * `egalitarian`: obște devălmașă. Entry and exit go through their own acts (admission at 18, death or other exit);
 * `canAdmit` is true for a minor who is now 18 or older.
 */
export function MemberActions({ member, egalitarian = false, canAdmit = false }: { member: M; egalitarian?: boolean; canAdmit?: boolean }) {
  const t = useT();
  const router = useRouter();
  const [edit, setEdit] = useState(false);
  const [archiving, setArchiving] = useState(false);
  const [erase, setErase] = useState(false);
  const [removal, setRemoval] = useState<null | "death" | "other">(null);
  const [admit, setAdmit] = useState(false);
  const [pending, start] = useTransition();
  const [v, setV] = useState({
    fullName: member.fullName,
    locality: member.locality ?? "",
    address: member.address ?? "",
    phone: member.phone ?? "",
    email: member.email ?? "",
    status: member.status as "active" | "deceased" | "succession" | "suspended" | "minor" | "exited",
    birthDate: member.birthDate ?? "",
    deathDate: member.deathDate ?? "",
    notes: member.notes ?? "",
  });

  function archive(restore = false) {
    start(async () => {
      const r = await archiveMemberAction(member.id, restore);
      if (!r.ok) return void showError(r.error);
      router.refresh();
      if (!restore)
        toast(t("{name} a fost arhivat.", { name: member.fullName }), {
          duration: 8000,
          action: { label: t("Anulează"), onClick: () => archive(true) },
        });
    });
  }

  const onTable = member.units > 0;
  const editableStatuses = egalitarian
    ? Object.keys(statusLabel).filter((k) => (onTable ? ["active", "suspended"] : [member.status]).includes(k))
    : Object.keys(statusLabel).filter((k) => !["minor", "exited"].includes(k));

  return (
    <>
      {egalitarian ? (
        onTable ? (
          <Button onClick={() => setRemoval("death")}>
            <UserMinusIcon /> {t("Înregistrează decesul")}
          </Button>
        ) : member.status === "minor" ? (
          <Button onClick={() => setAdmit(true)} disabled={!canAdmit} title={canAdmit ? undefined : t("Poate intra pe tabel după ce împlinește 18 ani.")}>
            <UserPlusIcon /> {t("Înscrie pe tabel")}
          </Button>
        ) : null
      ) : (
        <Button onClick={() => router.push(`/app/mutatii/nou?tip=mostenire&membru=${member.id}`)} disabled={member.units <= 0}>
          <ScrollIcon /> {t("Înregistrează moștenire")}
        </Button>
      )}
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button variant="outline" size="icon" aria-label={t("Alte acțiuni")} />}>
          <DotsThreeIcon weight="bold" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          <DropdownMenuItem onClick={() => setEdit(true)}>
            <PencilSimpleIcon /> {t("Editează datele")}
          </DropdownMenuItem>
          {egalitarian ? (
            <DropdownMenuItem disabled={!onTable} onClick={() => setRemoval("other")}>
              <SignOutIcon /> {t("Altă ieșire de pe tabel")}
            </DropdownMenuItem>
          ) : (
            <>
              <DropdownMenuItem disabled={member.units <= 0} onClick={() => router.push(`/app/mutatii/nou?tip=transfer&membru=${member.id}`)}>
                <ArrowsLeftRightIcon /> {t("Transferă cote")}
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => router.push(`/app/mutatii/nou?tip=corectie&membru=${member.id}`)}>
                <ScalesIcon /> {t("Corectează cota")}
              </DropdownMenuItem>
            </>
          )}
          <DropdownMenuSeparator />
          {member.archived ? (
            <>
              <DropdownMenuItem onClick={() => archive(true)}>
                <ArchiveIcon /> {t("Scoate din arhivă")}
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => setErase(true)}>
                <ArchiveIcon /> {t("Anonimizează (GDPR)")}
              </DropdownMenuItem>
            </>
          ) : (
            <DropdownMenuItem disabled={member.units > 0} onClick={() => setArchiving(true)}>
              <ArchiveIcon /> {member.units > 0 ? (egalitarian ? t("Arhivează (e pe tabel)") : t("Arhivează (are cote)")) : t("Arhivează")}
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      <ConfirmAction open={archiving} onOpenChange={setArchiving} subject={member.fullName} action={t("Arhivează")} onConfirm={() => archive(false)} />
      <Dialog open={erase} onOpenChange={setErase}>
        <DialogContent className="sm:max-w-[34.2857rem]">
          <DialogHeader>
            <DialogTitle>{t("Anonimizezi datele lui {name}?", { name: member.fullName })}</DialogTitle>
          </DialogHeader>
          <p className="text-base text-muted-foreground">
            {t(
              "Numele, adresa, telefonul și notele se șterg definitiv. Istoricul cotelor rămâne în registru sub „Persoană anonimizată”, ca totalurile obștii să rămână corecte. Folosește asta când persoana cere ștergerea datelor (GDPR). Nu se poate anula.",
            )}
          </p>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setErase(false)}>
              {t("Renunță")}
            </Button>
            <Button
              variant="destructive"
              disabled={pending}
              onClick={() =>
                start(async () => {
                  const r = await anonymizeMemberAction(member.id);
                  setErase(false);
                  if (!r.ok) return void showError(r.error);
                  toast.success(t("Datele personale au fost șterse."));
                  router.refresh();
                })
              }
            >
              {t("Anonimizează definitiv")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog open={edit} onOpenChange={setEdit}>
        <DialogContent className="sm:max-w-[40rem]">
          <DialogHeader>
            <DialogTitle>{t("Editează datele membrului")}</DialogTitle>
          </DialogHeader>
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              start(async () => {
                const r = await updateMemberAction({ id: member.id, ...v });
                if (!r.ok) return void showError(r.error);
                toast.success(t("Am salvat modificările."));
                setEdit(false);
                router.refresh();
              });
            }}
          >
            <Field label={t("Nume și prenume")} id="e-fn" required value={v.fullName} onChange={(x) => setV({ ...v, fullName: x })} />
            <div className="grid grid-cols-2 gap-3 mobile:grid-cols-1">
              <LocalityPicker label={t("Localitate")} id="e-loc" value={v.locality} onChange={(x) => setV({ ...v, locality: x })} />
              <Field label={t("Telefon")} id="e-ph" value={v.phone} onChange={(x) => setV({ ...v, phone: x })} />
              <Field label={t("Email")} id="e-em" type="email" value={v.email} onChange={(x) => setV({ ...v, email: x })} />
              <div className="space-y-1.5">
                <Label htmlFor="e-st">{t("Stare")}</Label>
                <select
                  id="e-st"
                  value={v.status}
                  onChange={(e) => setV({ ...v, status: e.target.value as typeof v.status })}
                  className="h-11 w-full rounded-md border border-input bg-background px-2 text-[1rem]"
                >
                  {editableStatuses.map((k) => (
                    <option key={k} value={k}>
                      {t(statusLabel[k])}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <Field label={t("Adresă")} id="e-ad" value={v.address} onChange={(x) => setV({ ...v, address: x })} />
            {egalitarian && (
              <Field
                label={t("Data nașterii")}
                id="e-bd"
                type="date"
                value={v.birthDate}
                onChange={(x) => setV({ ...v, birthDate: x })}
                hint={t("Data nașterii hotărăște când intră pe tabel (la 18 ani).")}
              />
            )}
            {(v.status === "deceased" || v.status === "succession") && (
              <Field label={t("Data decesului")} id="e-dd" type="date" value={v.deathDate} onChange={(x) => setV({ ...v, deathDate: x })} />
            )}
            <div className="space-y-1.5">
              <Label htmlFor="e-n">{t("Note interne")}</Label>
              <Textarea id="e-n" value={v.notes} onChange={(e) => setV({ ...v, notes: e.target.value })} />
            </div>
            <p className="text-xs text-muted-foreground">
              {egalitarian
                ? t("Intrarea pe tabel și ieșirea (deces, renunțare) nu se fac de aici: folosește butoanele din pagina membrului, ca să rămână urma actului.")
                : t("Cota nu se modifică de aici: înregistreaz-o ca schimbare în registru (moștenire, transfer sau corecție), ca să rămână urma actului.")}
            </p>
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setEdit(false)}>
                {t("Renunță")}
              </Button>
              <Button type="submit" disabled={pending}>
                {t("Salvează")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      {egalitarian && (
        <>
          <RemovalDialog
            open={removal !== null}
            onOpenChange={(o) => !o && setRemoval(null)}
            member={{ id: member.id, fullName: member.fullName }}
            defaultReason={removal === "other" ? "renounce" : "death"}
          />
          <AdmitDialog open={admit} onOpenChange={setAdmit} people={[{ id: member.id, fullName: member.fullName }]} />
        </>
      )}
    </>
  );
}
