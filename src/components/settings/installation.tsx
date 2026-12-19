"use client";
import { ArrowClockwiseIcon, ArrowSquareOutIcon, DatabaseIcon, DesktopTowerIcon, UsersThreeIcon, WifiHighIcon } from "@phosphor-icons/react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { useLocale, useT } from "@/i18n/client";
import { formatBytes } from "@/lib/documents";
import { fmtDateLong } from "@/lib/format";
import { toast } from "@/lib/toast";
import { backupNowAction, checkUpdateAction, setSignupOpenAction } from "@/server/actions/installation";
import type { InstallationInfo } from "@/server/installation";

function Section({ icon: Icon, title, children }: { icon: typeof DatabaseIcon; title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-lg border border-border p-5">
      <h3 className="flex items-center gap-2 font-semibold">
        <Icon className="size-5 text-brand" /> {title}
      </h3>
      <div className="mt-2 space-y-3 text-base">{children}</div>
    </section>
  );
}

/** Contul meu / Setări → Instalare: what only the installation's administrator sees and changes. */
export function InstallationPanel({ info }: { info: InstallationInfo }) {
  const t = useT();
  const locale = useLocale();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [update, setUpdate] = useState<{ latest: string | null; newer: boolean; url: string } | null>(null);
  const last = info.backup.last ? new Date(info.backup.last) : null;
  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-section font-semibold">{t("Instalarea Răzeș")}</h2>
        <p className="mt-1 max-w-[44rem] text-base text-muted-foreground">
          {t("Le vede doar administratorul instalării: persoana care a configurat Răzeș la prima pornire.")}
        </p>
      </div>

      <Section icon={UsersThreeIcon} title={t("Conturi noi")}>
        <p className="text-muted-foreground">
          {info.signupOpen
            ? t("Oricine deschide adresa aplicației își poate face cont și își poate adăuga obștea.")
            : t("Conturile noi se fac doar din linkurile de invitație trimise de proprietarul sau administratorul unei obști.")}
        </p>
        <Button
          variant="outline"
          disabled={pending}
          onClick={() =>
            start(async () => {
              const r = await setSignupOpenAction(!info.signupOpen);
              if (!r.ok) return void toast.error(r.error);
              router.refresh();
            })
          }
        >
          {info.signupOpen ? t("Închide înregistrarea (doar cu invitație)") : t("Permite oricui să își facă cont")}
        </Button>
      </Section>

      <Section icon={DatabaseIcon} title={t("Backup")}>
        {info.backup.on ? (
          <>
            <p className="text-muted-foreground">{t("O copie a tuturor datelor se face automat o dată pe zi, în folderul:")}</p>
            <p className="rounded-md bg-secondary/60 px-3 py-2 font-mono text-[0.9375rem] break-all">{info.backup.dir}</p>
            <p>
              {last
                ? t("Ultimul backup: {date}, ora {time} ({size}). Copii păstrate: {n}.", {
                    date: fmtDateLong(last.toISOString().slice(0, 10), locale),
                    time: last.toLocaleTimeString(locale === "hu" ? "hu-HU" : "ro-RO", { hour: "2-digit", minute: "2-digit" }),
                    size: formatBytes(info.backup.files[0]?.size ?? 0, locale),
                    n: info.backup.files.length,
                  })
                : t("Nu s-a făcut încă niciun backup.")}
            </p>
            <p className="text-muted-foreground">
              {t("Copiați din când în când folderul pe un stick sau într-un cloud: un backup ținut doar pe același calculator se pierde odată cu el.")}
            </p>
            <Button
              variant="outline"
              disabled={pending}
              onClick={() =>
                start(async () => {
                  const r = await backupNowAction();
                  if (!r.ok) return void toast.error(r.error);
                  toast.success(t("Backup-ul este gata."));
                  router.refresh();
                })
              }
            >
              {t("Fă un backup acum")}
            </Button>
          </>
        ) : (
          <p className="text-muted-foreground">
            {t("Backup-ul automat este oprit pe această instalare (RAZES_BACKUP=off). Copiile le face serverul sau găzduirea.")}
          </p>
        )}
      </Section>

      <Section icon={WifiHighIcon} title={t("Acces din rețea")}>
        {info.network.local ? (
          <p className="text-muted-foreground">
            {info.windows
              ? t(
                  "Răzeș se deschide doar pe acest calculator. Ca să lucrați și de pe alte calculatoare din birou, alegeți din meniul Start → Răzeș → „Permite accesul din rețea”.",
                )
              : t("Răzeș se deschide doar pe acest calculator.")}
          </p>
        ) : info.network.addresses.length ? (
          <>
            <p className="text-muted-foreground">{t("Colegii din aceeași rețea deschid Răzeș în browser la una dintre adresele:")}</p>
            <ul className="space-y-1 font-mono text-[0.9375rem]">
              {info.network.addresses.map((a) => (
                <li key={a}>{a}</li>
              ))}
            </ul>
          </>
        ) : (
          <p className="text-muted-foreground">{t("Adresa la care colegii deschid Răzeș este cea din bara browserului.")}</p>
        )}
      </Section>

      <Section icon={DesktopTowerIcon} title={t("Versiunea")}>
        <p>
          {t("Răzeș, versiunea {version}.", { version: info.version })}{" "}
          <span className="text-muted-foreground">
            {info.database === "pglite" ? t("Baza de date: inclusă în aplicație.") : t("Baza de date: PostgreSQL.")}
          </span>
        </p>
        {update &&
          (update.newer ? (
            <p className="font-medium text-brand">
              {t("Există o versiune nouă: {v}.", { v: update.latest ?? "" })}{" "}
              <a href={update.url} target="_blank" rel="noopener" className="inline-flex items-center gap-1 underline underline-offset-2">
                {t("Vezi ce s-a schimbat și descarcă")} <ArrowSquareOutIcon className="size-3.5" />
              </a>
            </p>
          ) : (
            <p className="text-muted-foreground">{t("Aveți cea mai nouă versiune.")}</p>
          ))}
        {info.updateCheck && (
          <Button
            variant="outline"
            disabled={pending}
            onClick={() =>
              start(async () => {
                const r = await checkUpdateAction();
                if (!r.ok) return void toast.error(r.error);
                setUpdate(r.data);
              })
            }
          >
            <ArrowClockwiseIcon /> {t("Verifică dacă există o versiune nouă")}
          </Button>
        )}
      </Section>
    </div>
  );
}
