"use client";
import { CopyIcon, DownloadSimpleIcon, LifebuoyIcon, PrinterIcon } from "@phosphor-icons/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Field } from "@/components/registry/add-members";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useT } from "@/i18n/client";
import { toast } from "@/lib/toast";
import { generateRecoveryCodesAction, recoverPasswordAction } from "@/server/actions/recovery";

/** The codes, once: copy, download as a text file or print, with what they are for written on the paper itself. */
export function RecoveryCodes({ codes, email }: { codes: string[]; email: string }) {
  const t = useT();
  const text = `${t("Coduri de recuperare a parolei Răzeș")}\n${email}\n\n${codes.join("\n")}\n\n${t("Fiecare cod merge o singură dată, pe pagina „Ați uitat parola?”.")}\n`;
  return (
    <div className="space-y-3">
      <p className="rounded-md bg-warning-soft px-3 py-2 text-base">
        {t(
          "Păstrați codurile tipărite sau într-un fișier, separat de calculator. Cu unul dintre ele vă alegeți o parolă nouă dacă o uitați. Nu le veți mai vedea aici.",
        )}
      </p>
      <ol className="grid grid-cols-2 gap-x-6 gap-y-1.5 rounded-lg border border-border px-4 py-3 font-mono text-[1rem] tabular">
        {codes.map((c) => (
          <li key={c}>{c}</li>
        ))}
      </ol>
      <div className="flex flex-wrap gap-2">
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
            a.href = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
            a.download = "razes-coduri-de-recuperare.txt";
            a.click();
            URL.revokeObjectURL(a.href);
          }}
        >
          <DownloadSimpleIcon /> {t("Descarcă")}
        </Button>
        <Button
          variant="outline"
          onClick={() => {
            const w = window.open("", "_blank", "width=600,height=700");
            if (!w) return;
            w.document.title = t("Coduri de recuperare a parolei Răzeș");
            const pre = w.document.createElement("pre");
            pre.style.font = "16px/1.6 monospace";
            pre.textContent = text;
            w.document.body.appendChild(pre);
            w.print();
          }}
        >
          <PrinterIcon /> {t("Tipărește")}
        </Button>
      </div>
    </div>
  );
}

/** Contul meu / Setări → Securitate: new recovery codes (the old ones stop working). */
export function RecoveryCodesPanel({ left, email }: { left: number; email: string }) {
  const t = useT();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [codes, setCodes] = useState<string[] | null>(null);
  const [pending, start] = useTransition();
  const close = () => {
    setOpen(false);
    setPassword("");
    if (codes) router.refresh();
    setCodes(null);
  };
  return (
    <section className="rounded-lg border border-border p-5">
      <h2 className="flex items-center gap-2 text-section font-semibold">
        <LifebuoyIcon className="size-5 text-brand" /> {t("Coduri de recuperare a parolei")}
      </h2>
      <p className="mt-1 max-w-[40rem] text-base text-muted-foreground">
        {t("Răzeș nu trimite emailuri. Dacă uitați parola, vă alegeți una nouă cu unul dintre aceste coduri, pe pagina „Ați uitat parola?”.")}
      </p>
      <p className="mt-2 text-base">
        {left > 0 ? t("Aveți {n} coduri nefolosite.", { n: left }) : t("Nu aveți coduri de recuperare. Generați-le acum și păstrați-le tipărite.")}
      </p>
      <Button className="mt-4" variant={left > 0 ? "outline" : "default"} onClick={() => setOpen(true)}>
        {left > 0 ? t("Generează coduri noi") : t("Generează codurile")}
      </Button>
      <Dialog open={open} onOpenChange={(o) => !o && close()}>
        <DialogContent className="sm:max-w-[34rem]">
          {codes ? (
            <div className="space-y-4">
              <DialogHeader>
                <DialogTitle>{t("Codurile de recuperare")}</DialogTitle>
              </DialogHeader>
              <RecoveryCodes codes={codes} email={email} />
              <DialogFooter>
                <Button onClick={close}>{t("Le-am salvat")}</Button>
              </DialogFooter>
            </div>
          ) : (
            <form
              className="space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                start(async () => {
                  const r = await generateRecoveryCodesAction({ password });
                  if (!r.ok) return void toast.error(r.error);
                  setCodes(r.data.codes);
                });
              }}
            >
              <DialogHeader>
                <DialogTitle>{t("Coduri de recuperare noi")}</DialogTitle>
                <DialogDescription>{t("Codurile vechi nu vor mai funcționa. Confirmă cu parola.")}</DialogDescription>
              </DialogHeader>
              <Field label={t("Parola")} id="rc-pw" type="password" required value={password} onChange={setPassword} />
              <DialogFooter>
                <Button type="button" variant="ghost" onClick={close}>
                  {t("Renunță")}
                </Button>
                <Button type="submit" disabled={pending || !password}>
                  {t("Continuă")}
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </section>
  );
}

/** /parola-uitata: a new password with a recovery code. */
export function RecoverForm() {
  const t = useT();
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [done, setDone] = useState(false);
  const [pending, start] = useTransition();
  if (done)
    return (
      <div className="mt-6 rounded-lg border border-brand/30 bg-brand-soft px-5 py-4">
        <p className="font-medium">{t("Parola a fost schimbată.")}</p>
        <Button className="mt-3" render={<Link href={`/autentificare?email=${encodeURIComponent(email)}`} />}>
          {t("Intră în cont")}
        </Button>
      </div>
    );
  return (
    <form
      className="mt-6 space-y-3.5"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const r = await recoverPasswordAction({ email, code, password });
          if (!r.ok) return void toast.error(r.error);
          setDone(true);
        });
      }}
    >
      <Field label={t("Email")} id="email" type="email" required value={email} onChange={setEmail} />
      <Field label={t("Cod de recuperare")} id="code" required value={code} onChange={setCode} placeholder="abcd-efgh-jkmn" />
      <Field label={t("Parolă nouă")} id="password" type="password" required value={password} onChange={setPassword} hint={t("Minimum 10 caractere.")} />
      <Button type="submit" className="h-11 w-full" disabled={pending}>
        {t("Salvează parola")}
      </Button>
    </form>
  );
}
