"use client";
import { CheckCircleIcon, CircleIcon, XIcon } from "@phosphor-icons/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { useT } from "@/i18n/client";
import { i18nKey } from "@/i18n/ro";
import { cn } from "@/lib/utils";
import { dismissOnboardingAction } from "@/server/actions/registry";

const STEPS = [
  { key: "profile", title: i18nKey("Descrie obștea și regulile de vot"), href: "/app/setari" },
  { key: "registry", title: i18nKey("Încarcă lista membrilor cu cotele lor"), href: "/app/membri?adauga=1" },
  { key: "mutation", title: i18nKey("Înregistrează o moștenire sau un transfer, cu actul"), href: "/app/mutatii/nou?tip=mostenire" },
  { key: "assembly", title: i18nKey("Pregătește adunarea generală și lista de prezență"), href: "/app/adunari?nou=1" },
  { key: "distribution", title: i18nKey("Calculează împărțirea lemnelor pe cote"), href: "/app/impartiri?nou=1" },
];

/** Egalitarian commons: the same five steps, in the words of an obște devălmașă. */
const STEPS_EGAL = [
  { key: "profile", title: i18nKey("Descrie obștea și regulile adunării"), href: "/app/setari" },
  { key: "registry", title: i18nKey("Încarcă tabelul proprietarilor, cu datele de naștere"), href: "/app/membri?adauga=1" },
  { key: "mutation", title: i18nKey("Actualizează tabelul: intrări la 18 ani și decese"), href: "/app/tabel-anual" },
  { key: "assembly", title: i18nKey("Pregătește adunarea generală și lista de prezență"), href: "/app/adunari?nou=1" },
  { key: "distribution", title: i18nKey("Împarte lemnele în mod egal"), href: "/app/impartiri?nou=1" },
];

export function Onboarding({ done, egalitarian = false }: { done: Record<string, boolean>; egalitarian?: boolean }) {
  const steps = egalitarian ? STEPS_EGAL : STEPS;
  const t = useT();
  const router = useRouter();
  const [, start] = useTransition();
  const count = steps.filter((s) => done[s.key]).length;
  return (
    <section className="mb-8 rounded-lg border border-border bg-background mobile:mb-6">
      <div className="flex items-center justify-between border-b border-border px-5 py-3.5 mobile:gap-2 mobile:py-2.5 mobile:pr-1.5 mobile:pl-4">
        <div>
          <h2 className="text-[1.0714rem] font-semibold">{t("Primii pași")}</h2>
          <p className="text-base text-muted-foreground">
            {t("{done} din {total} făcuți. Cam 10 minute dacă ai anexa la îndemână.", { done: count, total: steps.length })}
          </p>
        </div>
        <button
          type="button"
          aria-label={t("Ascunde primii pași")}
          className="rounded-md p-1.5 text-muted-foreground hover:bg-accent hover:text-foreground mobile:flex mobile:size-11 mobile:shrink-0 mobile:items-center mobile:justify-center"
          onClick={() =>
            start(async () => {
              await dismissOnboardingAction();
              router.refresh();
            })
          }
        >
          <XIcon className="size-4" />
        </button>
      </div>
      <ol className="grid grid-cols-5 divide-x divide-border mobile:grid-cols-1 mobile:divide-x-0 mobile:divide-y">
        {steps.map((s, i) => {
          const ok = !!done[s.key];
          return (
            <li key={s.key}>
              <Link
                href={s.href}
                className={cn(
                  "flex h-full flex-col gap-2 px-4 py-3.5 transition-colors hover:bg-accent/60 mobile:gap-1 mobile:py-3",
                  ok && "text-muted-foreground",
                )}
              >
                <span className="flex items-center gap-2 text-xs text-muted-foreground">
                  {ok ? <CheckCircleIcon className="size-4 text-brand" weight="fill" /> : <CircleIcon className="size-4" />}
                  {t("Pasul {n}", { n: i + 1 })}
                </span>
                <span className={cn("text-base leading-snug font-medium", ok && "line-through decoration-muted-foreground/40")}>{t(s.title)}</span>
              </Link>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
