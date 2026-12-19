"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, useTransition } from "react";
import { Field } from "@/components/registry/add-members";
import { RecoverForm } from "@/components/settings/recovery";
import { useTwoFactorErrorText } from "@/components/settings/two-factor";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useT } from "@/i18n/client";
import { authClient } from "@/lib/auth-client";
import { passwordScore } from "@/lib/password-strength";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/utils";

/** `signup`: registration is open on this installation (otherwise accounts come from invitation links). */
export function SignInForm({ signup = false }: { signup?: boolean }) {
  const t = useT();
  const router = useRouter();
  const sp = useSearchParams();
  const [email, setEmail] = useState(sp.get("email") ?? "");
  const [password, setPassword] = useState("");
  const [pending, start] = useTransition();
  return (
    <div>
      <h1 className="text-page font-semibold mobile:text-[1.625rem] mobile:leading-tight">{t("Intră în cont")}</h1>
      <p className="mt-1.5 text-muted-foreground">{t("Ține registrul obștii la zi, de oriunde.")}</p>
      <form
        className="mt-7 space-y-3.5"
        onSubmit={(e) => {
          e.preventDefault();
          start(async () => {
            const r = await authClient.signIn.email({ email, password });
            if (r.error)
              return void toast.error(
                r.error.status === 429 ? t("Prea multe încercări. Așteaptă un minut și încearcă din nou.") : t("Email sau parolă greșită."),
              );
            const next = sp.get("next");
            const safeNext = next && /^\/(?!\/)[^\\]*$/.test(next) ? next : null;
            // Password was right but the account has two-factor sign-in: ask for the code on the next screen.
            if (r.data && "twoFactorRedirect" in r.data && r.data.twoFactorRedirect) {
              const q = new URLSearchParams();
              if (safeNext) q.set("next", safeNext);
              return void router.push(`/autentificare/doi-pasi?${q}`);
            }
            router.push(safeNext ?? "/app");
            router.refresh();
          });
        }}
      >
        <Field label={t("Email")} id="email" type="email" required value={email} onChange={setEmail} />
        <Field label={t("Parolă")} id="password" type="password" required value={password} onChange={setPassword} />
        <div className="flex justify-end">
          <Link href="/parola-uitata" className="text-base font-medium text-brand underline underline-offset-4 mobile:py-2">
            {t("Ai uitat parola?")}
          </Link>
        </div>
        <Button type="submit" className="h-11 w-full" disabled={pending}>
          {pending ? t("Se verifică…") : t("Intră în cont")}
        </Button>
      </form>
      <p className="mt-6 text-base text-muted-foreground">
        {signup ? (
          <>
            {t("Nu ai cont?")}{" "}
            <Link href="/inregistrare" className="font-medium text-foreground underline underline-offset-2">
              {t("Creează unul")}
            </Link>
          </>
        ) : (
          t("Nu aveți cont? Cereți proprietarului sau administratorului obștii un link de invitație.")
        )}
      </p>
    </div>
  );
}

export function SignUpForm() {
  const t = useT();
  const router = useRouter();
  const sp = useSearchParams();
  // An invitation link sends people here with ?email=…&next=/invitatie/…: prefill the address and come back afterwards.
  const nextParam = sp.get("next");
  const safeNext = nextParam && /^\/(?!\/)[^\\]*$/.test(nextParam) ? nextParam : null;
  const [form, setForm] = useState({ name: "", email: sp.get("email") ?? "", password: "" });
  const [pending, start] = useTransition();
  return (
    <div>
      <h1 className="text-page font-semibold mobile:text-[1.625rem] mobile:leading-tight">{t("Creează contul obștii")}</h1>
      <form
        className="mt-7 space-y-3.5"
        onSubmit={(e) => {
          e.preventDefault();
          start(async () => {
            const r = await authClient.signUp.email({
              ...form,
            } as Parameters<typeof authClient.signUp.email>[0]);
            if (r.error)
              return void toast.error(
                r.error.message?.includes("exist")
                  ? t("Există deja un cont cu acest email.")
                  : r.error.code === "PASSWORD_TOO_SHORT"
                    ? t("Parola trebuie să aibă cel puțin 10 caractere.")
                    : r.error.code === "PASSWORD_COMPROMISED"
                      ? t("Această parolă a apărut în scurgeri de date publice. Alegeți alta.")
                      : r.error.status === 429
                        ? t("Prea multe încercări. Așteaptă un minut și încearcă din nou.")
                        : t("Nu am putut crea contul. Verifică datele."),
              );
            router.push(safeNext ?? "/app/start");
            router.refresh();
          });
        }}
      >
        <Field label={t("Numele tău")} id="name" required value={form.name} onChange={(v) => setForm({ ...form, name: v })} />
        <Field label={t("Email")} id="email" type="email" required value={form.email} onChange={(v) => setForm({ ...form, email: v })} />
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
        <Button type="submit" className="h-11 w-full" disabled={pending}>
          {pending ? t("Se creează…") : t("Creează contul")}
        </Button>
      </form>
      <p className="mt-6 text-base text-muted-foreground">
        {t("Ai deja cont?")}{" "}
        <Link href="/autentificare" className="font-medium text-foreground underline underline-offset-2">
          {t("Intră în cont")}
        </Link>
      </p>
    </div>
  );
}

/** Four-step meter under the password field: length first, then variety (src/lib/password-strength.ts). */
export function PasswordStrength({ password }: { password: string }) {
  const t = useT();
  if (!password) return null;
  const score = passwordScore(password);
  const labels = [t("Prea scurtă"), t("Slabă"), t("Acceptabilă"), t("Bună"), t("Foarte bună")];
  const tone = score <= 1 ? "bg-destructive" : score === 2 ? "bg-warning" : "bg-brand";
  return (
    <div className="-mt-1.5" aria-live="polite">
      <div className="flex gap-1">
        {[1, 2, 3, 4].map((i) => (
          <span key={i} className={cn("h-1 flex-1 rounded-full bg-muted", i <= score && tone)} />
        ))}
      </div>
      <p className="mt-1 text-xs text-muted-foreground">
        {t("Parolă: {level}", { level: labels[score] })}
        {score < 3 ? ` · ${t("Folosiți cel puțin 12 caractere, cu litere mari, cifre sau simboluri.")}` : ""}
      </p>
    </div>
  );
}

/**
 * "Ai uitat parola?": Răzeș sends no email. With a recovery code the person sets a new password here; otherwise the
 * commons' owner or an administrator gives a temporary one (Setări → Echipă), or whoever installed Răzeș resets it on
 * the server (pnpm reset-password).
 */
export function ForgotHelp() {
  const t = useT();
  return (
    <div>
      <h1 className="text-page font-semibold mobile:text-[1.625rem] mobile:leading-tight">{t("Ați uitat parola?")}</h1>
      <p className="mt-1.5 text-muted-foreground">{t("Aveți un cod de recuperare? Alegeți aici o parolă nouă.")}</p>
      <RecoverForm />
      <div className="mt-8 border-t border-border pt-5">
        <p className="font-medium">{t("Nu aveți niciun cod?")}</p>
        <ul className="mt-2 space-y-2 text-base text-muted-foreground">
          <li>
            {t(
              "Cereți proprietarului obștii sau unui administrator o parolă temporară. O generează din Setări → Echipă, iar la prima intrare vă alegeți una nouă.",
            )}
          </li>
          <li>{t("Sunteți chiar proprietarul? Persoana care a instalat Răzeș poate reseta parola de pe server, cu comanda pnpm reset-password.")}</li>
        </ul>
      </div>
      <p className="mt-6 text-base text-muted-foreground">
        <Link href="/autentificare" className="hover:text-foreground">
          ← {t("Înapoi la autentificare")}
        </Link>
      </p>
    </div>
  );
}

/** Second sign-in step for accounts with two-factor sign-in: 6-digit code from the authenticator app, or a backup code. */
export function TwoFactorForm() {
  const t = useT();
  const errorText = useTwoFactorErrorText();
  const router = useRouter();
  const sp = useSearchParams();
  const [backup, setBackup] = useState(false);
  const [code, setCode] = useState("");
  const [trust, setTrust] = useState(false);
  const [pending, start] = useTransition();
  const ready = backup ? code.trim().length >= 8 : code.length === 6;
  return (
    <div>
      <h1 className="text-page font-semibold mobile:text-[1.625rem] mobile:leading-tight">{t("Verificare în doi pași")}</h1>
      <p className="mt-1.5 text-muted-foreground">
        {backup
          ? t("Scrie unul dintre codurile de rezervă salvate când ai pornit verificarea în doi pași. Fiecare cod merge o singură dată.")
          : t("Deschide aplicația de autentificare de pe telefon și scrie codul de 6 cifre afișat pentru Răzeș.")}
      </p>
      <form
        className="mt-7 space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          start(async () => {
            const r = backup
              ? await authClient.twoFactor.verifyBackupCode({ code: code.trim(), trustDevice: trust })
              : await authClient.twoFactor.verifyTotp({ code, trustDevice: trust });
            if (r.error) return void toast.error(errorText(r.error));
            const next = sp.get("next");
            router.push(next && /^\/(?!\/)[^\\]*$/.test(next) ? next : "/app");
            router.refresh();
          });
        }}
      >
        <div className="space-y-1.5">
          <Label htmlFor="tf-code">{backup ? t("Cod de rezervă") : t("Codul de 6 cifre")}</Label>
          <Input
            id="tf-code"
            key={backup ? "backup" : "totp"}
            value={code}
            onChange={(e) => setCode(backup ? e.target.value : e.target.value.replace(/\D/g, "").slice(0, 6))}
            inputMode={backup ? "text" : "numeric"}
            autoComplete="one-time-code"
            autoFocus
            className={backup ? "h-11 font-mono text-[1.1429rem]" : "h-12 text-center font-mono text-[1.7143rem] tracking-[0.35em]"}
          />
        </div>
        <label className="flex cursor-pointer items-center gap-2.5 text-base">
          <input type="checkbox" checked={trust} onChange={(e) => setTrust(e.target.checked)} className="size-4 accent-[var(--brand)]" />
          {t("Ține-mă minte pe acest calculator 30 de zile")}
        </label>
        <Button type="submit" className="h-10 w-full" disabled={pending || !ready}>
          {pending ? t("Se verifică…") : t("Intră în cont")}
        </Button>
      </form>
      <button
        type="button"
        className="mt-5 text-base text-muted-foreground underline underline-offset-2 hover:text-foreground"
        onClick={() => {
          setBackup((b) => !b);
          setCode("");
        }}
      >
        {backup ? t("Folosește codul din aplicație") : t("Nu ai telefonul la tine? Folosește un cod de rezervă")}
      </button>
      <p className="mt-6 text-base text-muted-foreground">
        <Link href="/autentificare" className="hover:text-foreground">
          ← {t("Înapoi la autentificare")}
        </Link>
      </p>
    </div>
  );
}

/**
 * After a temporary password from an administrator: the person chooses their own before anything else opens. The
 * server action changes it with the temporary one as the current password and signs out every other session.
 */
export function NewPasswordForm({ action }: { action: (input: { current: string; next: string }) => Promise<{ ok: true } | { ok: false; error: string }> }) {
  const t = useT();
  const router = useRouter();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [pending, start] = useTransition();
  return (
    <div>
      <h1 className="text-page font-semibold mobile:text-[1.625rem] mobile:leading-tight">{t("Alegeți o parolă nouă")}</h1>
      <p className="mt-1.5 text-muted-foreground">{t("Ați intrat cu o parolă temporară. Alegeți acum una pe care o știți doar dumneavoastră.")}</p>
      <form
        className="mt-7 space-y-3.5"
        onSubmit={(e) => {
          e.preventDefault();
          start(async () => {
            const r = await action({ current, next });
            if (!r.ok) return void toast.error(r.error);
            toast.success(t("Parola a fost schimbată."));
            router.push("/app");
            router.refresh();
          });
        }}
      >
        <Field label={t("Parola temporară")} id="current" type="password" required value={current} onChange={setCurrent} />
        <Field label={t("Parolă nouă")} id="password" type="password" required value={next} onChange={setNext} hint={t("Minimum 10 caractere.")} />
        <PasswordStrength password={next} />
        <Button type="submit" className="h-11 w-full" disabled={pending}>
          {t("Salvează parola")}
        </Button>
      </form>
    </div>
  );
}
