"use client";
import { DownloadSimpleIcon, EnvelopeSimpleIcon } from "@phosphor-icons/react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Field } from "@/components/registry/add-members";
import { AccountArchiveButton } from "@/components/settings/account-archive";
import { CopyInviteLink, InviteLinkDialog, TemporaryPasswordButton } from "@/components/settings/team-access";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { SuggestInput } from "@/components/ui/suggest-input";
import { useLocale, useT } from "@/i18n/client";
import { i18nKey } from "@/i18n/ro";
import { authClient } from "@/lib/auth-client";
import { isDemoEmail } from "@/lib/demo-email";
import { fmtDate } from "@/lib/format";
import { toast } from "@/lib/toast";
import { showError } from "@/lib/toast-result";
import {
  cancelInvitationAction,
  deleteAccountAction,
  inviteAction,
  removeTeamMemberAction,
  setJobTitleAction,
  setTeamRoleAction,
} from "@/server/actions/account";

const roleLabel: Record<string, string> = { owner: i18nKey("Proprietar"), admin: i18nKey("Poate modifica"), member: i18nKey("Doar citire") };
const _num = (n: number, locale: string) => n.toLocaleString(locale === "hu" ? "hu-HU" : "ro-RO");

/** Suggestions only: the function is free text, in the commons' own words. */
const JOB_TITLES = [
  i18nKey("Președinte"),
  i18nKey("Vicepreședinte"),
  i18nKey("Membru în consiliul de administrare"),
  i18nKey("Secretar"),
  i18nKey("Casier"),
  i18nKey("Cenzor"),
  i18nKey("Contabil"),
  i18nKey("Ocol silvic"),
  i18nKey("Pădurar"),
];

export function TeamPanel({
  isAdmin,
  isOwner = false,
  currentOrgId,
  targets = [],
  members,
  invitations,
}: {
  isAdmin: boolean;
  /** The owner may change roles and remove administrators; administrators may remove read-only colleagues. */
  isOwner?: boolean;
  currentOrgId?: string;
  /** Commons the signed-in user manages: with more than one, the invitation can cover several at once. */
  targets?: { id: string; name: string }[];
  members: { id: string; role: string; name: string; email: string; you: boolean; jobTitle: string | null }[];
  invitations: { id: string; email: string; role: string | null; expiresAt: string }[];
}) {
  const t = useT();
  const locale = useLocale();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"admin" | "member">("admin");
  const [jobTitle, setJobTitle] = useState("");
  const [orgIds, setOrgIds] = useState<Set<string>>(() => new Set(currentOrgId ? [currentOrgId] : []));
  const [pending, start] = useTransition();
  const [confirmRemove, setConfirmRemove] = useState<string | null>(null);
  const [sentInvite, setSentInvite] = useState<{ id: string; email: string } | null>(null);
  const many = targets.length > 1;
  const act = (fn: () => Promise<{ ok: true } | { ok: false; error: string }>, done: string) =>
    start(async () => {
      const r = await fn();
      if (!r.ok) return void showError(r.error);
      toast.success(done);
      setConfirmRemove(null);
      router.refresh();
    });
  return (
    <div className="space-y-8">
      <section>
        <h2 className="mb-1 text-section font-semibold">{t("Cine ține registrul")}</h2>
        <p className="mb-4 text-base text-muted-foreground">
          {t("Președintele, membrii consiliului, cenzorii sau contabilul. Membrii obștii nu au nevoie de cont.")}
        </p>
        <ul className="divide-y divide-border rounded-lg border border-border">
          {members.map((m) => (
            <li key={m.id} className="flex items-center justify-between px-4 py-3 mobile:flex-wrap mobile:gap-x-3 mobile:gap-y-1 mobile:px-3.5">
              <div className="min-w-0">
                <div className="font-medium">
                  {m.name} {m.you && <span className="text-xs font-normal text-muted-foreground">{t("(tu)")}</span>}
                </div>
                <div className="text-base text-muted-foreground mobile:text-xs mobile:wrap-anywhere">
                  {[m.jobTitle, isDemoEmail(m.email) ? null : m.email].filter(Boolean).join(" · ")}
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-end gap-2">
                {(isAdmin || m.you) && <JobTitleEdit memberId={m.id} name={m.name} current={m.jobTitle} />}
                {isOwner && !m.you && m.role !== "owner" ? (
                  <select
                    aria-label={t("Rolul lui {name}", { name: m.name })}
                    value={m.role}
                    disabled={pending}
                    onChange={(e) =>
                      act(() => setTeamRoleAction(m.id, e.target.value as "admin" | "member"), t("Am schimbat rolul lui {name}.", { name: m.name }))
                    }
                    className="h-10 rounded-md border border-input bg-background px-2 text-base"
                  >
                    <option value="member">{t("Doar citire")}</option>
                    <option value="admin">{t("Poate modifica")}</option>
                  </select>
                ) : (
                  <span className="text-base text-muted-foreground">{roleLabel[m.role] ? t(roleLabel[m.role]) : m.role}</span>
                )}
                {isAdmin && !m.you && m.role !== "owner" && (isOwner || m.role === "member") && confirmRemove !== m.id && (
                  <TemporaryPasswordButton memberId={m.id} name={m.name} />
                )}
                {isAdmin &&
                  !m.you &&
                  m.role !== "owner" &&
                  (isOwner || m.role === "member") &&
                  (confirmRemove === m.id ? (
                    <>
                      <Button
                        size="sm"
                        variant="destructive"
                        disabled={pending}
                        onClick={() => act(() => removeTeamMemberAction(m.id), t("{name} nu mai are acces la obște.", { name: m.name }))}
                      >
                        {t("Da, scoate-l")}
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => setConfirmRemove(null)}>
                        {t("Renunță")}
                      </Button>
                    </>
                  ) : (
                    <Button size="sm" variant="outline" onClick={() => setConfirmRemove(m.id)}>
                      {t("Scoate din echipă")}
                    </Button>
                  ))}
              </div>
            </li>
          ))}
          {invitations.map((i) => (
            <li
              key={i.id}
              className="flex items-center justify-between px-4 py-3 text-muted-foreground mobile:flex-wrap mobile:gap-x-3 mobile:gap-y-1 mobile:px-3.5"
            >
              <div className="flex items-center gap-2 mobile:min-w-0 mobile:wrap-anywhere">
                <EnvelopeSimpleIcon className="size-4 mobile:shrink-0" /> {isDemoEmail(i.email) ? t("Persoană invitată (exemplu)") : i.email}
              </div>
              <div className="flex flex-wrap items-center justify-end gap-2">
                <span className="text-base">
                  {i.role && roleLabel[i.role] ? `${t(roleLabel[i.role])} · ` : ""}
                  {t("invitat, expiră {date}", { date: fmtDate(i.expiresAt, locale) })}
                </span>
                {isAdmin && <CopyInviteLink id={i.id} />}
                {isAdmin && (
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={pending}
                    onClick={() => act(() => cancelInvitationAction(i.id), t("Am anulat invitația către {email}.", { email: i.email }))}
                  >
                    {t("Anulează invitația")}
                  </Button>
                )}
              </div>
            </li>
          ))}
        </ul>
      </section>
      {isAdmin && (
        <form
          className="grid @min-[51rem]/settings:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_19.5rem_auto] items-end gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            start(async () => {
              const r = await inviteAction({ email, role, orgIds: many ? [...orgIds] : undefined, jobTitle });
              if (!r.ok) return void showError(r.error);
              if (r.data.skipped.length) toast.info(t("Deja în echipă sau deja invitat în: {list}.", { list: r.data.skipped.join(", ") }), { duration: 10000 });
              if (r.data.invitationId) setSentInvite({ id: r.data.invitationId, email });
              setEmail("");
              setJobTitle("");
              router.refresh();
            });
          }}
        >
          <Field label={t("Invită pe cineva")} id="inv" type="email" required value={email} onChange={setEmail} placeholder={t("contabil@exemplu.ro")} />
          <div className="space-y-1.5">
            <Label htmlFor="inv-title">{t("Funcția în obște (opțional)")}</Label>
            <SuggestInput
              id="inv-title"
              value={jobTitle}
              onChange={setJobTitle}
              suggestions={JOB_TITLES.map((x) => t(x))}
              maxLength={80}
              placeholder={t("de ex. Contabil, Cenzor")}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="role">{t("Rol")}</Label>
            <select
              id="role"
              value={role}
              onChange={(e) => setRole(e.target.value as "admin" | "member")}
              className="h-11 w-full rounded-md border border-input bg-background px-2 text-[1rem]"
            >
              <option value="member">{t("Doar citire (ex. cenzor)")}</option>
              <option value="admin">{t("Poate modifica (consiliu, contabil)")}</option>
            </select>
          </div>
          <Button type="submit" disabled={pending || (many && orgIds.size === 0)}>
            {t("Creează invitația")}
          </Button>
          {many && (
            <fieldset className="@min-[51rem]/settings:col-span-4">
              <legend className="mb-1.5 text-base font-medium">{t("În ce obști are acces")}</legend>
              <p className="mb-2 text-base text-muted-foreground">
                {t("Primește un singur link și acceptă toate obștile bifate odată. Rolul ales e același în fiecare.")}
              </p>
              <div className="grid gap-x-6 gap-y-1 @min-[40rem]/settings:grid-cols-2">
                {targets.map((o) => (
                  <label key={o.id} className="flex min-h-10 items-center gap-2.5 text-base">
                    <input
                      type="checkbox"
                      className="size-4 shrink-0 accent-[var(--brand)]"
                      checked={orgIds.has(o.id)}
                      onChange={() =>
                        setOrgIds((s) => {
                          const n = new Set(s);
                          if (n.has(o.id)) n.delete(o.id);
                          else n.add(o.id);
                          return n;
                        })
                      }
                    />
                    <span className="min-w-0 wrap-anywhere">
                      {o.name}
                      {o.id === currentOrgId && <span className="ml-1.5 text-muted-foreground">{t("(cea deschisă acum)")}</span>}
                    </span>
                  </label>
                ))}
              </div>
              {targets.length > 2 && (
                <div className="mt-2 flex gap-3 text-base">
                  <button type="button" className="text-brand underline underline-offset-2" onClick={() => setOrgIds(new Set(targets.map((o) => o.id)))}>
                    {t("Toate")}
                  </button>
                  <button
                    type="button"
                    className="text-brand underline underline-offset-2"
                    onClick={() => setOrgIds(new Set(currentOrgId ? [currentOrgId] : []))}
                  >
                    {t("Doar cea deschisă")}
                  </button>
                </div>
              )}
            </fieldset>
          )}
        </form>
      )}
      <InviteLinkDialog invite={sentInvite} onClose={() => setSentInvite(null)} />
    </div>
  );
}

export function AccountPanel({ email, canExport = true }: { email: string; canExport?: boolean }) {
  const t = useT();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [confirm, setConfirm] = useState("");
  const [password, setPassword] = useState("");
  const [pending, start] = useTransition();
  return (
    <div className="space-y-8">
      {canExport && (
        <section className="rounded-lg border border-border p-5 mobile:p-4">
          <h2 className="text-section font-semibold">{t("Exportă datele obștii")}</h2>
          <p className="mt-1 text-base text-muted-foreground">
            {t(
              "Toate datele obștii, într-o arhivă ZIP: un fișier Excel cu registrul, schimbările, adunările, împărțirile, conducerea și jurnalul, documentele scanate în foldere și un fișier pentru alte programe. Datele sunt ale obștii; le poți lua oricând. O arhivă mare se poate descărca în câteva minute.",
            )}
          </p>
          <Button variant="outline" className="mt-4" render={<a href="/api/export" />}>
            <DownloadSimpleIcon /> {t("Descarcă exportul")}
          </Button>
        </section>
      )}
      <section className="rounded-lg border border-border p-5 mobile:p-4">
        <h2 className="text-section font-semibold">{t("Arhiva tuturor obștilor tale")}</h2>
        <p className="mt-1 text-base text-muted-foreground">
          {t(
            "Pentru cine administrează mai multe obști: o singură arhivă ZIP, cu câte un folder pentru fiecare obște în care ești proprietar sau administrator, plus datele contului. Se poate descărca o dată la 10 minute.",
          )}
        </p>
        <AccountArchiveButton className="mt-4" />
      </section>
      <section className="rounded-lg border border-destructive/30 p-5">
        <h2 className="text-section font-semibold">{t("Șterge contul")}</h2>
        <p className="mt-1 text-base text-muted-foreground">
          {t(
            "Contul și obștile în care ești singurul utilizator se șterg definitiv, cu tot cu registrul, după 30 de zile. Până atunci, dacă te autentifici din nou, poți anula ștergerea. Exportă datele înainte.",
          )}
        </p>
        <Button variant="destructive" className="mt-4" onClick={() => setOpen(true)}>
          {t("Șterge contul")}
        </Button>
      </section>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-[32.8571rem]">
          <DialogHeader>
            <DialogTitle>{t("Ștergi contul?")}</DialogTitle>
            <DialogDescription>
              {t(
                "Ștergerea devine definitivă după 30 de zile; până atunci o poți anula autentificându-te. Scrie adresa ta de email ({email}) și parola ca să confirmi.",
                {
                  email,
                },
              )}
            </DialogDescription>
          </DialogHeader>
          <div className="rounded-lg border border-border bg-secondary/50 p-4">
            <div className="text-base font-medium">{t("Vrei să-ți salvezi întâi toate datele?")}</div>
            <p className="mt-0.5 text-[0.8571rem] text-muted-foreground">
              {t(
                "O arhivă cu toate obștile pe care le administrezi, câte un folder fiecare, și datele contului. O poți descărca și în cele 30 de zile, intrând în cont.",
              )}
            </p>
            <AccountArchiveButton className="mt-3" />
          </div>
          <Field label={t("Adresa de email")} id="del" value={confirm} onChange={setConfirm} />
          <Field label={t("Parola")} id="del-pw" type="password" value={password} onChange={setPassword} />
          <DialogFooter>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              {t("Renunță")}
            </Button>
            <Button
              variant="destructive"
              disabled={pending || confirm.trim().toLowerCase() !== email.toLowerCase()}
              onClick={() =>
                start(async () => {
                  const r = await deleteAccountAction({ email: confirm, password });
                  if (!r.ok) return void showError(r.error);
                  await authClient.signOut().catch(() => {});
                  toast.success(t("Contul va fi șters definitiv peste 30 de zile. Dacă vă răzgândiți, autentificați-vă din nou."), { duration: 12000 });
                  router.push("/");
                })
              }
            >
              {t("Șterge contul")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/** Small inline editor for someone's function in the commons (free text with suggestions). */
function JobTitleEdit({ memberId, name, current }: { memberId: string; name: string; current: string | null }) {
  const t = useT();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState(current ?? "");
  const [pending, start] = useTransition();
  return (
    <>
      <Button variant="ghost" size="sm" onClick={() => setOpen(true)}>
        {current ? t("Schimbă funcția") : t("Adaugă funcția")}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-[28rem]">
          <DialogHeader>
            <DialogTitle>{t("Funcția lui {name} în obște", { name })}</DialogTitle>
            <DialogDescription>{t("Doar descrie persoana (Președinte, Cenzor, Contabil…); accesul rămâne cel din rol.")}</DialogDescription>
          </DialogHeader>
          <form
            id={`jt-${memberId}`}
            onSubmit={(e) => {
              e.preventDefault();
              start(async () => {
                const r = await setJobTitleAction({ memberId, jobTitle: value });
                if (!r.ok) return void showError(r.error);
                toast.success(t("Am salvat funcția."));
                setOpen(false);
                router.refresh();
              });
            }}
          >
            <Label htmlFor={`jt-in-${memberId}`}>{t("Funcția")}</Label>
            <SuggestInput
              id={`jt-in-${memberId}`}
              value={value}
              onChange={setValue}
              suggestions={JOB_TITLES.map((x) => t(x))}
              maxLength={80}
              className="mt-1.5"
            />
          </form>
          <DialogFooter>
            <Button type="submit" form={`jt-${memberId}`} disabled={pending}>
              {t("Salvează")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
