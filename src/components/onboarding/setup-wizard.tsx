"use client";
import { ArrowRightIcon, CheckCircleIcon, DatabaseIcon, DesktopIcon, LifebuoyIcon, UserCircleIcon } from "@phosphor-icons/react";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { PasswordStrength } from "@/components/auth/forms";
import { Field } from "@/components/registry/add-members";
import { RecoveryCodes } from "@/components/settings/recovery";
import { Button } from "@/components/ui/button";
import { setLocaleCookie, useLocale, useT } from "@/i18n/client";
import { LOCALE_NAMES, LOCALES } from "@/i18n/config";
import { authClient } from "@/lib/auth-client";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/utils";
import { generateRecoveryCodesAction } from "@/server/actions/recovery";

type Step = 1 | 2 | 3 | 4;

/**
 * /configurare, four screens: 1 welcome and language · 2 the administrator's account · 3 recovery codes (Răzeș sends no
 * email, so these are the way back in) · 4 the icon on the desktop and the backups, then the first commons.
 */
export function SetupWizard({
  initialStep,
  initialEmail,
  windows,
  backup,
  builtInDb,
}: {
  initialStep: 1 | 3;
  initialEmail: string;
  windows: boolean;
  backup: string | null;
  builtInDb: boolean;
}) {
  const t = useT();
  const locale = useLocale();
  const router = useRouter();
  const [step, setStep] = useState<Step>(initialStep);
  const [form, setForm] = useState({ name: "", email: initialEmail, password: "" });
  const [codes, setCodes] = useState<string[] | null>(null);
  const [confirmPw, setConfirmPw] = useState("");
  const [saved, setSaved] = useState(false);
  const [pending, start] = useTransition();
  const heading = useRef<HTMLHeadingElement>(null);
  const go = (s: Step) => {
    setStep(s);
    requestAnimationFrame(() => {
      window.scrollTo({ top: 0 });
      heading.current?.focus();
    });
  };

  const makeCodes = (password: string) =>
    start(async () => {
      const r = await generateRecoveryCodesAction({ password });
      if (!r.ok) return void toast.error(r.error);
      setCodes(r.data.codes);
      go(3);
    });

  const createAccount = () =>
    start(async () => {
      const r = await authClient.signUp.email({ ...form });
      if (r.error)
        return void toast.error(
          r.error.code === "PASSWORD_TOO_SHORT"
            ? t("Parola trebuie să aibă cel puțin 10 caractere.")
            : r.error.code === "PASSWORD_COMPROMISED"
              ? t("Această parolă a apărut în scurgeri de date publice. Alegeți alta.")
              : r.error.code === "SIGNUP_CLOSED"
                ? t("Răzeș are deja un administrator. Intrați în cont.")
                : t("Nu am putut crea contul. Verifică datele."),
        );
      makeCodes(form.password);
    });

  const titles: Record<Step, string> = {
    1: t("Bun venit în Răzeș"),
    2: t("Contul administratorului"),
    3: t("Codurile de recuperare"),
    4: t("Totul e pregătit"),
  };

  return (
    <div>
      <p className="text-base font-medium text-muted-foreground">{t("Pasul {n} din 4", { n: step })}</p>
      <div className="mt-2 mb-8 flex gap-1.5" aria-hidden>
        {[1, 2, 3, 4].map((i) => (
          <span key={i} className={cn("h-1.5 flex-1 rounded-full", i <= step ? "bg-brand" : "bg-border")} />
        ))}
      </div>
      <h1 ref={heading} tabIndex={-1} className="text-page font-semibold outline-none mobile:text-[1.625rem] mobile:leading-tight">
        {titles[step]}
      </h1>

      {step === 1 && (
        <div className="mt-4 space-y-6">
          <p className="text-[1.125rem] text-muted-foreground">
            {t(
              "Răzeș ține registrul membrilor și al cotelor, moștenirile, adunările generale și împărțirile obștii. Datele stau doar pe acest calculator sau server; nimeni din afară nu le vede.",
            )}
          </p>
          <div>
            <p className="mb-2 font-medium">{t("Limba aplicației")}</p>
            <div className="flex gap-2">
              {LOCALES.map((l) => (
                <Button
                  key={l}
                  variant={l === locale ? "default" : "outline"}
                  onClick={() => {
                    setLocaleCookie(l);
                    router.refresh();
                  }}
                >
                  {LOCALE_NAMES[l]}
                </Button>
              ))}
            </div>
            <p className="mt-2 text-base text-muted-foreground">{t("Fiecare persoană își poate schimba limba oricând, din colțul de sus.")}</p>
          </div>
          <ol className="space-y-3 rounded-lg border border-border bg-background p-5">
            {[
              [UserCircleIcon, t("Faceți contul administratorului: cel care configurează Răzeș și invită colegii.")],
              [LifebuoyIcon, t("Păstrați codurile de recuperare: cu ele vă alegeți o parolă nouă dacă o uitați.")],
              [DatabaseIcon, t("Aflați unde se fac copiile de siguranță și cum deschideți Răzeș.")],
            ].map(([Icon, text], i) => {
              const I = Icon as typeof UserCircleIcon;
              return (
                <li key={String(i)} className="flex items-start gap-3">
                  <I className="mt-0.5 size-6 shrink-0 text-brand" />
                  <span>{text as string}</span>
                </li>
              );
            })}
          </ol>
          <div className="flex justify-end">
            <Button size="lg" onClick={() => go(2)}>
              {t("Începem")} <ArrowRightIcon />
            </Button>
          </div>
        </div>
      )}

      {step === 2 && (
        <form
          className="mt-4 space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            createAccount();
          }}
        >
          <p className="text-[1.125rem] text-muted-foreground">
            {t("De obicei, președintele obștii sau persoana care se ocupă de calculator. Din acest cont veți crea obștea și veți invita colegii.")}
          </p>
          <Field label={t("Numele dumneavoastră")} id="name" required value={form.name} onChange={(v) => setForm({ ...form, name: v })} />
          <Field
            label={t("Email")}
            id="email"
            type="email"
            required
            value={form.email}
            onChange={(v) => setForm({ ...form, email: v })}
            hint={t("Este numele cu care intrați în cont. Răzeș nu trimite emailuri.")}
          />
          <Field
            label={t("Parolă")}
            id="password"
            type="password"
            required
            value={form.password}
            onChange={(v) => setForm({ ...form, password: v })}
            hint={t("Minimum 10 caractere.")}
          />
          <PasswordStrength password={form.password} />
          <div className="flex justify-between gap-3">
            <Button type="button" variant="outline" size="lg" onClick={() => go(1)}>
              {t("Înapoi")}
            </Button>
            <Button type="submit" size="lg" disabled={pending}>
              {pending ? t("Se creează…") : t("Creează contul")}
            </Button>
          </div>
        </form>
      )}

      {step === 3 && (
        <div className="mt-4 space-y-5">
          <p className="text-[1.125rem] text-muted-foreground">
            {t("Răzeș nu trimite emailuri, deci nu există „link de resetare a parolei”. Dacă vă uitați parola, intrați cu unul dintre aceste coduri.")}
          </p>
          {codes ? (
            <>
              <RecoveryCodes codes={codes} email={form.email} />
              <label className="flex items-center gap-2.5 text-[1.0625rem]">
                <input type="checkbox" checked={saved} onChange={(e) => setSaved(e.target.checked)} className="size-5 accent-[var(--brand)]" />
                {t("Am tipărit sau am salvat codurile")}
              </label>
              <div className="flex justify-end">
                <Button size="lg" disabled={!saved} onClick={() => go(4)}>
                  {t("Continuă")} <ArrowRightIcon />
                </Button>
              </div>
            </>
          ) : (
            // Back after a reload: the account exists, the codes were not made yet.
            <form
              className="space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                makeCodes(confirmPw);
              }}
            >
              <Field label={t("Parola")} id="pw" type="password" required value={confirmPw} onChange={setConfirmPw} />
              <div className="flex justify-end">
                <Button type="submit" size="lg" disabled={pending || !confirmPw}>
                  {t("Generează codurile")}
                </Button>
              </div>
            </form>
          )}
        </div>
      )}

      {step === 4 && (
        <div className="mt-4 space-y-5">
          <div className="flex items-start gap-3 rounded-lg border border-border bg-background p-5">
            <DesktopIcon className="mt-0.5 size-7 shrink-0 text-brand" />
            <div>
              <p className="font-semibold">{t("Cum deschideți Răzeș")}</p>
              <p className="mt-1 text-muted-foreground">
                {windows
                  ? t("Iconița Răzeș este pe Desktop și în meniul Start. Un dublu-clic pornește aplicația și o deschide într-o fereastră proprie.")
                  : t(
                      "În Chrome sau Edge, apăsați iconița de instalare din bara de adrese (sau meniul ⋮ → Instalați Răzeș). Apare o iconiță pe Desktop care deschide aplicația direct.",
                    )}
              </p>
            </div>
          </div>
          <div className="flex items-start gap-3 rounded-lg border border-border bg-background p-5">
            <DatabaseIcon className="mt-0.5 size-7 shrink-0 text-brand" />
            <div>
              <p className="font-semibold">{t("Copiile de siguranță")}</p>
              {backup ? (
                <>
                  <p className="mt-1 text-muted-foreground">{t("O dată pe zi, Răzeș face singur o copie a tuturor datelor, în folderul:")}</p>
                  <p className="mt-2 rounded-md bg-secondary/60 px-3 py-2 font-mono text-[0.9375rem] break-all">{backup}</p>
                  <p className="mt-2 text-muted-foreground">{t("Copiați-l din când în când pe un stick sau într-un cloud.")}</p>
                </>
              ) : (
                <p className="mt-1 text-muted-foreground">
                  {builtInDb
                    ? t("Backup-ul automat este oprit. Copiați periodic folderul de date al aplicației.")
                    : t("Datele sunt în baza PostgreSQL a serverului: copiile de siguranță le face serverul sau găzduirea.")}
                </p>
              )}
            </div>
          </div>
          <div className="flex items-start gap-3 rounded-lg border border-brand/30 bg-brand-soft p-5">
            <CheckCircleIcon weight="fill" className="mt-0.5 size-7 shrink-0 text-brand" />
            <p>{t("Acum creați obștea. Colegii îi invitați apoi din Setări → Echipă, cu un link pe care li-l trimiteți.")}</p>
          </div>
          <div className="flex justify-end">
            <Button
              size="lg"
              onClick={() => {
                router.push("/app/obste-noua");
                router.refresh();
              }}
            >
              {t("Creez obștea")} <ArrowRightIcon />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
