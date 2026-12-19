"use client";
import { ArrowLeftIcon, ArrowRightIcon, ClockIcon, MicrosoftExcelLogoIcon } from "@phosphor-icons/react";
import Link from "next/link";
import { useRef, useState, useTransition } from "react";
import { Help } from "@/components/app/help";
import { QuorumSelect, UnitSelect } from "@/components/settings/statute-fields";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { CountyPicker, LocalityPicker } from "@/components/ui/place-picker";
import { useLocale, useT } from "@/i18n/client";
import { kindLabel } from "@/i18n/ro";
import { applyRegisterMode, type ProfileValues } from "@/lib/profile-defaults";
import { showError } from "@/lib/toast-result";
import { cn } from "@/lib/utils";
import { createObsteAction } from "@/server/actions/account";
import { ChoiceCards, TextField } from "./fields";

type Step = 1 | 2 | 3 | 4 | 5;
type Errors = Partial<Record<"name" | "legalName" | "shareUnit" | "quorumPct" | "secondCallQuorumPct", string>>;

const select = "h-11 w-full rounded-md border border-input bg-card px-2.5 text-[1.0625rem]";

/**
 * /app/obste-noua: one commons, one topic per screen. 1 rights · 2 identification · 3 statute rules · 4 check and create
 * · 5 how to bring in the member list. Everything typed is kept when going back.
 */
export function NewCommonsWizard({ initial }: { initial: ProfileValues }) {
  const t = useT();
  const locale = useLocale();
  const [step, setStep] = useState<Step>(1);
  const [v, setV] = useState(initial);
  // The legal name follows the short name until it is edited by hand.
  const [legalTouched, setLegalTouched] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [pending, start] = useTransition();
  const heading = useRef<HTMLHeadingElement>(null);
  const set = <K extends keyof ProfileValues>(k: K, val: ProfileValues[K]) => setV((s) => ({ ...s, [k]: val }));
  const egal = v.registerMode === "egalitarian";

  const go = (s: Step) => {
    setErrors({});
    setStep(s);
    // New screen: start at the top and let screen readers announce its title.
    requestAnimationFrame(() => {
      window.scrollTo({ top: 0 });
      heading.current?.focus();
    });
  };

  const checkIdentity = (): Errors => {
    const e: Errors = {};
    if (v.name.trim().length < 3) e.name = t("Scrieți numele obștii (cel puțin 3 litere).");
    if (legalTouched && v.legalName.trim().length > 0 && v.legalName.trim().length < 3)
      e.legalName = t("Denumirea juridică are cel puțin 3 litere. Lăsați câmpul gol ca să folosim numele scurt.");
    return e;
  };
  const checkRules = (): Errors => {
    const e: Errors = {};
    if (!egal && !v.shareUnit.trim()) e.shareUnit = t("Scrieți unitatea în care se măsoară cotele.");
    if (!Number.isInteger(v.quorumPct) || v.quorumPct < 1 || v.quorumPct > 100) e.quorumPct = t("Scrieți un procent între 1 și 100.");
    if (!Number.isInteger(v.secondCallQuorumPct) || v.secondCallQuorumPct < 0 || v.secondCallQuorumPct > 100)
      e.secondCallQuorumPct = t("Scrieți un procent între 0 și 100.");
    return e;
  };
  const next = (check: () => Errors, to: Step) => {
    const e = check();
    setErrors(e);
    if (Object.keys(e).length) {
      // Field ids are the error keys: take the person to the first thing to fix.
      document.getElementById(Object.keys(e)[0] ?? "")?.focus();
      return;
    }
    go(to);
  };

  const create = () => {
    start(async () => {
      const legalName = v.legalName.trim() || v.name.trim();
      const r = await createObsteAction({ ...v, legalName });
      if (!r.ok) return void showError(r.error);
      go(5);
    });
  };

  const titles: Record<Step, string> = {
    1: t("Cum se împart drepturile în obște?"),
    2: t("Datele obștii"),
    3: t("Reguli din statut"),
    4: t("Verificați și creați obștea"),
    5: t("Obștea a fost creată"),
  };
  const intros: Record<Step, string> = {
    1: t("Alegeți varianta care se potrivește registrului obștii. De ea depind voturile și cvorumul."),
    2: t("Le găsiți în statut și în actele de înregistrare. Câmpurile marcate „opțional” le puteți completa mai târziu."),
    3: t("Nu știți sigur? Lăsați valorile obișnuite; le puteți schimba oricând din Setări."),
    4: t("Citiți încă o dată ce ați ales. Puteți modifica orice înainte să creați obștea."),
    5: t("Mai rămâne lista membrilor. Alegeți cum vreți să o adăugați."),
  };

  return (
    <div>
      <div className="mb-7">
        <p className="text-[1.0625rem] font-medium text-muted-foreground">{t("Pasul {n} din {total}", { n: step, total: 5 })}</p>
        <div className="mt-2.5 grid grid-cols-5 gap-1.5" aria-hidden>
          {[1, 2, 3, 4, 5].map((i) => (
            <span key={i} className={cn("h-1.5 rounded-full", i <= step ? "bg-brand" : "bg-border")} />
          ))}
        </div>
      </div>
      <h1 ref={heading} tabIndex={-1} className="text-page font-semibold outline-none mobile:text-[1.625rem] mobile:leading-tight">
        {titles[step]}
      </h1>
      <p className="mt-3 text-[1.125rem] text-muted-foreground">{intros[step]}</p>

      <div className="mt-8 rounded-lg border border-border bg-background p-8">
        {step === 1 && (
          <ChoiceCards
            large
            legend={t("Cum se împart drepturile în obște")}
            name="registerMode"
            value={v.registerMode}
            onChange={(x) => setV((s) => applyRegisterMode(s, x, locale))}
            options={[
              {
                value: "shares",
                title: t("Pe cote"),
                text: t("Fiecare membru are cota lui (stânjeni, hectare, drepturi), moștenită prin certificat. Composesorate și obști „inegale”."),
                example: t("De exemplu: Ion Popa – 12,5 stânjeni; Maria Ene – 3 dramuri."),
              },
              {
                value: "egalitarian",
                title: t("Egalitar"),
                text: t("Fiecare membru de pe tabel are un drept egal: intră la 18 ani, iese la deces. Obști devălmașe, ca în Vrancea."),
                example: t("De exemplu: Ion Popa – 1 drept; Maria Ene – 1 drept."),
              },
            ]}
          />
        )}

        {step === 2 && (
          <div className="space-y-6">
            <TextField
              label={t("Numele scurt al obștii")}
              id="name"
              required
              value={v.name}
              onChange={(x) => setV((s) => ({ ...s, name: x, legalName: legalTouched ? s.legalName : x }))}
              placeholder={t("ex. Composesoratul Valea Brazilor")}
              hint={t("Așa apare în aplicație și în meniul obștilor.")}
              error={errors.name}
            />
            <TextField
              label={t("Denumirea juridică")}
              id="legalName"
              value={v.legalName}
              onChange={(x) => {
                setLegalTouched(true);
                set("legalName", x);
              }}
              hint={t("Ca în statut. Apare pe procese-verbale și pe tabele.")}
              error={errors.legalName}
            />
            <div className="grid grid-cols-2 gap-6 mobile:grid-cols-1">
              <div className="space-y-1.5">
                <Label htmlFor="kind">{t("Forma asociativă")}</Label>
                <select id="kind" value={v.kind} onChange={(e) => set("kind", e.target.value as ProfileValues["kind"])} className={select}>
                  {Object.entries(kindLabel).map(([k, l]) => (
                    <option key={k} value={k}>
                      {t(l)}
                    </option>
                  ))}
                </select>
              </div>
              <TextField label={t("CIF (opțional)")} id="cif" value={v.cif} onChange={(x) => set("cif", x)} />
              <CountyPicker label={t("Județ")} id="county" value={v.county} onChange={(x) => set("county", x)} inputClassName="text-[1.0625rem]" />
              <LocalityPicker
                label={t("Localitate")}
                id="locality"
                county={v.county}
                value={v.locality}
                onChange={(x) => set("locality", x)}
                inputClassName="text-[1.0625rem]"
              />
            </div>
            <TextField
              label={t("Înregistrare (opțional)")}
              id="reg"
              value={v.registryInfo}
              onChange={(x) => set("registryInfo", x)}
              hint={t("Registrul asociațiilor sau hotărârea judecătorească.")}
            />
          </div>
        )}

        {step === 3 && (
          <div className="space-y-7">
            {egal ? (
              <p className="rounded-md bg-secondary px-4 py-3 text-[1.0625rem] text-muted-foreground">
                {t(
                  "Într-o obște egalitară fiecare membru de pe tabel are un drept: se votează un membru – un vot, iar cvorumul se calculează pe persoane prezente.",
                )}
              </p>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-6 mobile:grid-cols-1">
                  <UnitSelect
                    id="shareUnit"
                    label={t("Unitatea cotelor")}
                    value={v.shareUnit}
                    onChange={(x) => set("shareUnit", x)}
                    hint={t("Cum scrie în statut sau în anexă. Dacă nu e în listă, alegeți „Altă unitate…”.")}
                    error={errors.shareUnit}
                    selectClassName={select}
                  />
                  <div className="space-y-1.5">
                    <Label htmlFor="dec">{t("Zecimale afișate")}</Label>
                    <select id="dec" value={v.shareDecimals} onChange={(e) => set("shareDecimals", Number(e.target.value))} className={select}>
                      {[0, 1, 2, 3, 4].map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </select>
                    <p className="text-xs text-muted-foreground">{t("Câte cifre după virgulă au cotele din statut.")}</p>
                  </div>
                </div>
                <ChoiceCards
                  legend={t("Cum se votează în adunarea generală")}
                  name="votingMode"
                  value={v.votingMode}
                  onChange={(x) => set("votingMode", x)}
                  options={[
                    { value: "weighted", title: t("Pe cote"), text: t("Fiecare membru votează cu cota lui (obștile „inegale”).") },
                    { value: "equal", title: t("Un membru, un vot"), text: t("Toți membrii au vot egal (obștile „egale”).") },
                  ]}
                />
                <ChoiceCards
                  legend={t("Cum se calculează cvorumul")}
                  name="quorumBasis"
                  value={v.quorumBasis}
                  onChange={(x) => set("quorumBasis", x)}
                  options={[
                    { value: "shares", title: t("După cote prezente"), text: t("Procent din totalul cotelor obștii.") },
                    { value: "members", title: t("După membri prezenți"), text: t("Procent din numărul membrilor cu drept de vot.") },
                  ]}
                />
              </>
            )}
            <div>
              <div className="mb-3 flex items-center gap-2 text-base font-semibold">
                {t("Cvorumul cerut de statut")} <Help topic="cvorum" />
              </div>
              <div className="grid grid-cols-2 gap-6 mobile:grid-cols-1">
                <QuorumSelect
                  id="quorumPct"
                  call={1}
                  label={t("Cvorum la prima convocare")}
                  value={v.quorumPct}
                  onChange={(x) => set("quorumPct", x)}
                  hint={t("Cât din obște trebuie să fie prezent, după statut.")}
                  error={errors.quorumPct}
                  selectClassName={select}
                />
                <QuorumSelect
                  id="secondCallQuorumPct"
                  call={2}
                  label={t("Cvorum la a doua convocare")}
                  value={v.secondCallQuorumPct}
                  onChange={(x) => set("secondCallQuorumPct", x)}
                  hint={t("Dacă la prima convocare nu s-a întrunit cvorumul.")}
                  error={errors.secondCallQuorumPct}
                  selectClassName={select}
                />
              </div>
            </div>
          </div>
        )}

        {step === 4 && (
          <div className="space-y-7">
            <Summary title={t("Drepturile")} onEdit={() => go(1)} rows={[[t("Felul registrului"), egal ? t("Egalitar") : t("Pe cote")]]} />
            <Summary
              title={t("Datele obștii")}
              onEdit={() => go(2)}
              rows={[
                [t("Numele scurt"), v.name],
                [t("Denumirea juridică"), v.legalName.trim() || v.name],
                [t("Forma asociativă"), t(kindLabel[v.kind] ?? "")],
                [t("CIF"), v.cif],
                [t("Județ"), v.county],
                [t("Localitate"), v.locality],
                [t("Înregistrare"), v.registryInfo],
              ]}
            />
            <Summary
              title={t("Reguli din statut")}
              onEdit={() => go(3)}
              rows={[
                ...(egal
                  ? [[t("Vot"), t("Un membru, un vot")] as [string, string], [t("Cvorum"), t("După membri prezenți")] as [string, string]]
                  : [
                      [t("Unitatea cotelor"), v.shareUnit] as [string, string],
                      [t("Zecimale afișate"), String(v.shareDecimals)] as [string, string],
                      [t("Vot"), v.votingMode === "weighted" ? t("Pe cote") : t("Un membru, un vot")] as [string, string],
                      [t("Cvorum"), v.quorumBasis === "shares" ? t("După cote prezente") : t("După membri prezenți")] as [string, string],
                    ]),
                [t("Cvorum la prima convocare (%)"), `${v.quorumPct} %`],
                [t("Cvorum la a doua convocare (%)"), v.secondCallQuorumPct === 0 ? t("valabilă indiferent de câți participă") : `${v.secondCallQuorumPct} %`],
              ]}
            />
          </div>
        )}

        {step === 5 && (
          <div className="space-y-8">
            <div className="grid gap-4">
              <NextCard
                href="/app/membri?adauga=1"
                icon={<MicrosoftExcelLogoIcon className="size-7" />}
                title={t("Adaug lista din Excel acum")}
                text={t("Încărcați fișierul Excel sau lipiți coloanele copiate. Vedeți fiecare rând înainte să salvăm și puteți anula importul.")}
                primary
              />
              <NextCard
                href="/app"
                icon={<ClockIcon className="size-7" />}
                title={t("Mai târziu")}
                text={t("Mergeți la pagina principală. Adăugați membrii când sunteți gata, din pagina Membri.")}
              />
            </div>
          </div>
        )}
      </div>

      {step < 5 && (
        <div className="mt-7 flex items-center justify-between gap-4">
          {step === 1 ? (
            <Button variant="outline" size="lg" render={<Link href="/app/start" />}>
              <ArrowLeftIcon data-icon="inline-start" /> {t("Înapoi")}
            </Button>
          ) : (
            <Button variant="outline" size="lg" disabled={pending} onClick={() => go((step - 1) as Step)}>
              <ArrowLeftIcon data-icon="inline-start" /> {t("Înapoi")}
            </Button>
          )}
          {step === 1 && (
            <Button size="lg" onClick={() => go(2)}>
              {t("Continuă")} <ArrowRightIcon data-icon="inline-end" />
            </Button>
          )}
          {step === 2 && (
            <Button size="lg" onClick={() => next(checkIdentity, 3)}>
              {t("Continuă")} <ArrowRightIcon data-icon="inline-end" />
            </Button>
          )}
          {step === 3 && (
            <Button size="lg" onClick={() => next(checkRules, 4)}>
              {t("Continuă")} <ArrowRightIcon data-icon="inline-end" />
            </Button>
          )}
          {step === 4 && (
            <Button size="lg" disabled={pending} onClick={create}>
              {pending ? t("Se creează…") : t("Creează obștea")}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}

function Summary({ title, rows, onEdit }: { title: string; rows: [string, string][]; onEdit: () => void }) {
  const t = useT();
  return (
    <section className="border-b border-border pb-6 last-of-type:border-0">
      <div className="flex items-baseline justify-between gap-4">
        <h2 className="text-section font-semibold">{title}</h2>
        <Button variant="link" className="min-h-0 px-0 text-[1.0625rem]" onClick={onEdit}>
          {t("Modifică")}
        </Button>
      </div>
      <dl className="mt-3 grid grid-cols-[minmax(12rem,16rem)_1fr] gap-x-6 gap-y-2 text-[1.0625rem] mobile:grid-cols-1 mobile:gap-y-0 mobile:[&_dd]:mb-2.5 mobile:[&_dt]:text-xs">
        {rows.map(([k, val]) => (
          <div key={k} className="contents">
            <dt className="text-muted-foreground">{k}</dt>
            <dd className="min-w-0 wrap-anywhere">{val || "—"}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function NextCard({ href, icon, title, text, primary = false }: { href: string; icon: React.ReactNode; title: string; text: string; primary?: boolean }) {
  return (
    <Link
      href={href}
      className={cn(
        "group flex items-center gap-5 rounded-lg border px-6 py-5 transition-colors hover:border-brand hover:bg-brand-soft/40",
        primary ? "border-brand" : "border-border",
      )}
    >
      <span className="flex size-12 shrink-0 items-center justify-center rounded-lg bg-brand-soft text-brand">{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block text-[1.1875rem] font-semibold leading-snug">{title}</span>
        <span className="mt-1 block text-base text-muted-foreground">{text}</span>
      </span>
      <ArrowRightIcon className="size-5 shrink-0 text-muted-foreground transition-colors group-hover:text-brand" />
    </Link>
  );
}
