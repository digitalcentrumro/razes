"use client";
import { CheckCircleIcon, CopyIcon, DownloadSimpleIcon, ShieldCheckIcon } from "@phosphor-icons/react";
import { useRouter } from "next/navigation";
import QRCode from "qrcode";
import { useState, useTransition } from "react";
import { Field } from "@/components/registry/add-members";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useT } from "@/i18n/client";
import { authClient } from "@/lib/auth-client";
import { toast } from "@/lib/toast";

type Step = "closed" | "password" | "scan" | "codes" | "disable" | "regen";

/** Maps Better Auth errors to plain sentences. */
export function useTwoFactorErrorText() {
  const t = useT();
  return (e: { status?: number; code?: string; message?: string } | null | undefined) => {
    if (!e) return t("A apărut o eroare neașteptată. Încearcă din nou.");
    if (e.status === 429 || e.code === "TOO_MANY_ATTEMPTS_REQUEST_NEW_CODE" || e.code === "ACCOUNT_TEMPORARILY_LOCKED")
      return t("Prea multe încercări. Așteaptă un minut și încearcă din nou.");
    if (e.code === "INVALID_TWO_FACTOR_COOKIE") return t("Verificarea a expirat. Intră din nou în cont cu emailul și parola.");
    if (e.code === "INVALID_PASSWORD") return t("Parola nu este corectă.");
    if (e.code === "INVALID_CODE" || e.code === "INVALID_TWO_FACTOR_AUTHENTICATION" || e.code === "INVALID_BACKUP_CODE")
      return t("Codul nu este corect. Verifică ora telefonului și încearcă din nou.");
    return t("A apărut o eroare neașteptată. Încearcă din nou.");
  };
}

export function BackupCodes({ codes }: { codes: string[] }) {
  const t = useT();
  const text = codes.join("\n");
  return (
    <div className="space-y-3">
      <p className="rounded-md bg-warning-soft px-3 py-2 text-base">
        {t(
          "Păstrează aceste coduri într-un loc sigur (tipărite sau într-un fișier). Fiecare cod merge o singură dată, dacă pierzi telefonul. Nu le vei mai vedea aici.",
        )}
      </p>
      <ol className="grid grid-cols-2 gap-x-6 gap-y-1.5 rounded-lg border border-border px-4 py-3 font-mono text-[1rem] tabular">
        {codes.map((c) => (
          <li key={c}>{c}</li>
        ))}
      </ol>
      <div className="flex gap-2">
        <Button
          variant="outline"
          onClick={() => {
            void navigator.clipboard.writeText(text);
            toast.success(t("Am copiat codurile."));
          }}
        >
          <CopyIcon /> {t("Copiază")}
        </Button>
        <Button
          variant="outline"
          onClick={() => {
            const a = document.createElement("a");
            a.href = URL.createObjectURL(new Blob([`${t("Coduri de rezervă Răzeș")}\n\n${text}\n`], { type: "text/plain;charset=utf-8" }));
            a.download = "razes-coduri-de-rezerva.txt";
            a.click();
            URL.revokeObjectURL(a.href);
          }}
        >
          <DownloadSimpleIcon /> {t("Descarcă")}
        </Button>
      </div>
    </div>
  );
}

/**
 * Settings → Securitate: optional two-step sign-in with an authenticator app and single-use backup codes.
 */
export function TwoFactorPanel({ enabled }: { enabled: boolean }) {
  const t = useT();
  const errorText = useTwoFactorErrorText();
  const router = useRouter();
  const [step, setStep] = useState<Step>("closed");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [qr, setQr] = useState("");
  const [secret, setSecret] = useState("");
  const [codes, setCodes] = useState<string[]>([]);
  const [pending, start] = useTransition();

  const close = () => {
    const finished = step === "codes";
    setStep("closed");
    setPassword("");
    setCode("");
    setQr("");
    setSecret("");
    setCodes([]);
    if (finished) router.refresh();
  };

  const begin = () =>
    start(async () => {
      const r = await authClient.twoFactor.enable({ password, issuer: "Răzeș" });
      if (r.error || !r.data || !("totpURI" in r.data) || !r.data.totpURI) return void toast.error(errorText(r.error));
      setCodes(r.data.backupCodes ?? []);
      setSecret(new URL(r.data.totpURI).searchParams.get("secret") ?? "");
      setQr(await QRCode.toDataURL(r.data.totpURI, { margin: 1, width: 220 }));
      setStep("scan");
    });

  const confirm = () =>
    start(async () => {
      const r = await authClient.twoFactor.verifyTotp({ code: code.trim() });
      if (r.error) return void toast.error(errorText(r.error));
      toast.success(t("Autentificarea în doi pași este pornită."));
      setStep("codes");
    });

  const disable = () =>
    start(async () => {
      const r = await authClient.twoFactor.disable({ password });
      if (r.error) return void toast.error(errorText(r.error));
      toast.success(t("Autentificarea în doi pași este oprită."));
      close();
      router.refresh();
    });

  const regenerate = () =>
    start(async () => {
      const r = await authClient.twoFactor.generateBackupCodes({ password });
      if (r.error || !r.data) return void toast.error(errorText(r.error));
      setCodes(r.data.backupCodes);
      setStep("codes");
    });

  return (
    <section className="rounded-lg border border-border p-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="flex items-center gap-2 text-section font-semibold">
            <ShieldCheckIcon className="size-5 text-brand" /> {t("Autentificare în doi pași")}
          </h2>
          <p className="mt-1 max-w-[40rem] text-base text-muted-foreground">
            {t(
              "Pe lângă parolă, la intrarea în cont ți se cere un cod de 6 cifre din telefon. Așa, nimeni nu-ți poate deschide contul doar pentru că a aflat parola.",
            )}
          </p>
          {enabled && <p className="mt-2 text-base">{t("Metoda: aplicație de autentificare, cu coduri de rezervă.")}</p>}
        </div>
        <span
          className={
            enabled
              ? "inline-flex shrink-0 items-center gap-1.5 rounded-full bg-brand-soft px-2.5 py-1 text-[0.8571rem] font-medium text-brand"
              : "inline-flex shrink-0 items-center rounded-full bg-secondary px-2.5 py-1 text-[0.8571rem] font-medium text-muted-foreground"
          }
        >
          {enabled && <CheckCircleIcon weight="fill" className="size-4" />}
          {enabled ? t("Pornită") : t("Oprită")}
        </span>
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        {enabled ? (
          <>
            <Button variant="outline" onClick={() => setStep("regen")}>
              {t("Generează coduri de rezervă noi")}
            </Button>
            <Button variant="outline" onClick={() => setStep("disable")}>
              {t("Oprește autentificarea în doi pași")}
            </Button>
          </>
        ) : (
          <Button onClick={() => setStep("password")}>{t("Pornește cu aplicația de autentificare")}</Button>
        )}
      </div>

      <Dialog open={step !== "closed"} onOpenChange={(o) => !o && close()}>
        <DialogContent className="sm:max-w-[34rem]">
          {(step === "password" || step === "disable" || step === "regen") && (
            <form
              className="space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                if (step === "password") begin();
                else if (step === "disable") disable();
                else regenerate();
              }}
            >
              <DialogHeader>
                <DialogTitle>
                  {step === "password"
                    ? t("Pornește autentificarea în doi pași")
                    : step === "disable"
                      ? t("Oprești autentificarea în doi pași?")
                      : t("Coduri de rezervă noi")}
                </DialogTitle>
                <DialogDescription>
                  {step === "password"
                    ? t(
                        "Ai nevoie de o aplicație de autentificare pe telefon, de exemplu Google Authenticator sau Microsoft Authenticator. Confirmă întâi parola.",
                      )
                    : step === "disable"
                      ? t("Contul va fi protejat doar de parolă. Confirmă cu parola.")
                      : t("Codurile vechi nu vor mai funcționa. Confirmă cu parola.")}
                </DialogDescription>
              </DialogHeader>
              <Field label={t("Parola")} id="tf-pw" type="password" required value={password} onChange={setPassword} />
              <DialogFooter>
                <Button type="button" variant="ghost" onClick={close}>
                  {t("Renunță")}
                </Button>
                <Button type="submit" variant={step === "disable" ? "destructive" : "default"} disabled={pending || !password}>
                  {step === "disable" ? t("Oprește") : t("Continuă")}
                </Button>
              </DialogFooter>
            </form>
          )}
          {step === "scan" && (
            <form
              className="space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                confirm();
              }}
            >
              <DialogHeader>
                <DialogTitle>{t("Scanează codul cu telefonul")}</DialogTitle>
                <DialogDescription>
                  {t("Deschide aplicația de autentificare, alege „Adaugă cont” și scanează imaginea. Apoi scrie mai jos codul de 6 cifre afișat în aplicație.")}
                </DialogDescription>
              </DialogHeader>
              <div className="flex items-center gap-5">
                {qr && (
                  // biome-ignore lint/performance/noImgElement: generated data URL, no optimisation needed
                  <img src={qr} alt={t("Cod QR pentru aplicația de autentificare")} className="size-[11rem] rounded-md border border-border" />
                )}
                <div className="min-w-0 text-base">
                  <p className="text-muted-foreground">{t("Nu poți scana? Introdu manual cheia:")}</p>
                  <p className="mt-1 font-mono text-base break-all select-all">{secret}</p>
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="tf-code">{t("Codul de 6 cifre")}</Label>
                <Input
                  id="tf-code"
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  autoFocus
                  className="h-11 w-[10rem] text-center font-mono text-[1.4286rem] tracking-[0.3em]"
                />
              </div>
              <DialogFooter>
                <Button type="button" variant="ghost" onClick={close}>
                  {t("Renunță")}
                </Button>
                <Button type="submit" disabled={pending || code.length !== 6}>
                  {t("Confirmă")}
                </Button>
              </DialogFooter>
            </form>
          )}
          {step === "codes" && (
            <div className="space-y-4">
              <DialogHeader>
                <DialogTitle>{t("Coduri de rezervă")}</DialogTitle>
                <DialogDescription>{t("Dacă pierzi telefonul, intri în cont cu unul dintre aceste coduri.")}</DialogDescription>
              </DialogHeader>
              <BackupCodes codes={codes} />
              <DialogFooter>
                <Button onClick={close}>{t("Le-am salvat")}</Button>
              </DialogFooter>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </section>
  );
}
