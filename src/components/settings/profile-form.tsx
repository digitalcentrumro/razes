"use client";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Help } from "@/components/app/help";
import { Field } from "@/components/registry/add-members";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { CountyPicker, LocalityPicker } from "@/components/ui/place-picker";
import { useLocale, useT } from "@/i18n/client";
import { kindLabel } from "@/i18n/ro";
import { applyRegisterMode, type ProfileValues } from "@/lib/profile-defaults";
import { toast } from "@/lib/toast";
import { showError } from "@/lib/toast-result";
import { cn } from "@/lib/utils";
import { createObsteAction, updateProfileAction } from "@/server/actions/account";
import { QuorumSelect, UnitSelect } from "./statute-fields";

export type { ProfileValues };

export function ProfileForm({ initial, mode, modeLocked = false }: { initial: ProfileValues; mode: "create" | "edit"; modeLocked?: boolean }) {
  const t = useT();
  const locale = useLocale();
  const router = useRouter();
  const [v, setV] = useState(initial);
  const [pending, start] = useTransition();
  const set = <K extends keyof ProfileValues>(k: K, val: ProfileValues[K]) => setV((s) => ({ ...s, [k]: val }));
  const egal = v.registerMode === "egalitarian";

  return (
    <form
      className="space-y-8"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const payload = { ...v, legalName: v.legalName || v.name };
          const r = mode === "create" ? await createObsteAction(payload) : await updateProfileAction(payload);
          if (!r.ok) return void showError(r.error);
          toast.success(mode === "create" ? t("Obștea a fost creată.") : t("Am salvat datele obștii."));
          router.push(mode === "create" ? "/app/membri?adauga=1" : "/app/setari");
          router.refresh();
        });
      }}
    >
      <section className="space-y-2">
        <Choice
          label={t("Cum se împart drepturile în obște")}
          value={v.registerMode}
          disabled={modeLocked}
          onChange={(x) => setV((s) => applyRegisterMode(s, x, locale))}
          options={[
            {
              value: "shares",
              title: t("Pe cote"),
              text: t("Fiecare membru are cota lui (stânjeni, hectare, drepturi), moștenită prin certificat. Composesorate și obști „inegale”."),
            },
            {
              value: "egalitarian",
              title: t("Egalitar"),
              text: t("Fiecare membru de pe tabel are un drept egal: intră la 18 ani, iese la deces. Obști devălmașe, ca în Vrancea."),
            },
          ]}
        />
        {modeLocked && (
          <p className="text-base text-muted-foreground">{t("Felul registrului (pe cote sau egalitar) se poate schimba doar cât timp registrul e gol.")}</p>
        )}
      </section>
      <section className="space-y-3">
        <h3 className="text-[1.0714rem] font-semibold">{t("Identificare")}</h3>
        <div className="grid grid-cols-2 gap-5 mobile:grid-cols-1">
          <Field
            label={t("Numele scurt")}
            id="name"
            required
            value={v.name}
            onChange={(x) => set("name", x)}
            placeholder={t("ex. Composesoratul Valea Brazilor")}
          />
          <Field label={t("Denumirea juridică")} id="legalName" value={v.legalName} onChange={(x) => set("legalName", x)} placeholder={t("ca în statut")} />
          <div className="space-y-1.5">
            <Label htmlFor="kind">{t("Forma asociativă")}</Label>
            <select
              id="kind"
              value={v.kind}
              onChange={(e) => set("kind", e.target.value as ProfileValues["kind"])}
              className="h-11 w-full rounded-md border border-input bg-background px-2 text-[1rem]"
            >
              {Object.entries(kindLabel).map(([k, l]) => (
                <option key={k} value={k}>
                  {t(l)}
                </option>
              ))}
            </select>
          </div>
          <Field label={t("CIF")} id="cif" value={v.cif} onChange={(x) => set("cif", x)} />
          <CountyPicker label={t("Județ")} id="county" value={v.county} onChange={(x) => set("county", x)} />
          <LocalityPicker label={t("Localitate")} id="locality" county={v.county} value={v.locality} onChange={(x) => set("locality", x)} />
        </div>
        <Field
          label={t("Înregistrare (registrul asociațiilor, hotărâre judecătorească)")}
          id="reg"
          value={v.registryInfo}
          onChange={(x) => set("registryInfo", x)}
        />
        <Field
          label={t("Ocolul silvic care administrează pădurea (opțional)")}
          id="forest-office"
          value={v.forestOffice ?? ""}
          onChange={(x) => set("forestOffice", x)}
          placeholder={t("de ex. Ocolul Silvic Vatra Dornei")}
        />
      </section>
      <section className="space-y-3">
        <h3 className="text-[1.0714rem] font-semibold">{egal ? t("Vot și cvorum, conform statutului") : t("Cote și vot, conform statutului")}</h3>
        {egal ? (
          <p className="rounded-md bg-secondary px-3 py-2 text-base text-muted-foreground">
            {t(
              "Într-o obște egalitară fiecare membru de pe tabel are un drept: se votează un membru – un vot, iar cvorumul se calculează pe persoane prezente.",
            )}
          </p>
        ) : (
          <div className="grid grid-cols-2 gap-5 mobile:grid-cols-1">
            <UnitSelect
              id="unit"
              label={t("Unitatea cotelor")}
              value={v.shareUnit}
              onChange={(x) => set("shareUnit", x)}
              selectClassName="h-11 w-full rounded-md border border-input bg-background px-2 text-[1rem]"
            />
            <div className="space-y-1.5">
              <Label htmlFor="dec">{t("Zecimale afișate")}</Label>
              <select
                id="dec"
                value={v.shareDecimals}
                onChange={(e) => set("shareDecimals", Number(e.target.value))}
                className="h-11 w-full rounded-md border border-input bg-background px-2 text-[1rem]"
              >
                {[0, 1, 2, 3, 4].map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}
        {!egal && (
          <>
            <Choice
              label={t("Cum se votează în adunarea generală")}
              value={v.votingMode}
              onChange={(x) => set("votingMode", x)}
              options={[
                { value: "weighted", title: t("Pe cote"), text: t("Fiecare membru votează cu cota lui (obștile „inegale”).") },
                { value: "equal", title: t("Un membru, un vot"), text: t("Toți membrii au vot egal (obștile „egale”).") },
              ]}
            />
            <Choice
              label={t("Cum se calculează cvorumul")}
              value={v.quorumBasis}
              onChange={(x) => set("quorumBasis", x)}
              options={[
                { value: "shares", title: t("După cote prezente"), text: t("Procent din totalul cotelor obștii.") },
                { value: "members", title: t("După membri prezenți"), text: t("Procent din numărul membrilor cu drept de vot.") },
              ]}
            />
          </>
        )}
        <div className="flex items-center gap-2 pt-1 text-base font-medium">
          {t("Cvorumul cerut de statut")} <Help topic="cvorum" />
        </div>
        <div className="grid grid-cols-2 gap-5 mobile:grid-cols-1">
          <QuorumSelect
            id="q1"
            call={1}
            label={t("Cvorum la prima convocare")}
            value={v.quorumPct}
            onChange={(x) => set("quorumPct", x)}
            hint={t("Cât din obște trebuie să fie prezent, după statut.")}
            selectClassName="h-11 w-full rounded-md border border-input bg-background px-2 text-[1rem]"
          />
          <QuorumSelect
            id="q2"
            call={2}
            label={t("Cvorum la a doua convocare")}
            value={v.secondCallQuorumPct}
            onChange={(x) => set("secondCallQuorumPct", x)}
            hint={t("Dacă la prima convocare nu s-a întrunit cvorumul.")}
            selectClassName="h-11 w-full rounded-md border border-input bg-background px-2 text-[1rem]"
          />
        </div>
      </section>
      <div className="flex justify-end gap-2 border-t border-border pt-5">
        <Button type="submit" disabled={pending}>
          {pending ? t("Se salvează…") : mode === "create" ? t("Creează obștea și continuă") : t("Salvează")}
        </Button>
      </div>
    </form>
  );
}

function Choice<T extends string>({
  label,
  value,
  onChange,
  options,
  disabled = false,
}: {
  label: string;
  value: T;
  onChange: (v: T) => void;
  options: { value: T; title: string; text: string }[];
  disabled?: boolean;
}) {
  return (
    <fieldset className="space-y-1.5">
      <legend className="mb-1.5 text-sm font-medium">{label}</legend>
      <div className="grid grid-cols-2 gap-5 mobile:grid-cols-1">
        {options.map((o) => (
          <label
            key={o.value}
            className={cn(
              "flex cursor-pointer gap-3 rounded-lg border border-border p-3 transition-colors hover:border-input",
              value === o.value && "border-brand bg-brand-soft/60",
              disabled && "cursor-not-allowed opacity-70 hover:border-border",
            )}
          >
            <input type="radio" className="mt-1 accent-[var(--brand)]" checked={value === o.value} disabled={disabled} onChange={() => onChange(o.value)} />
            <span>
              <span className="block font-medium">{o.title}</span>
              <span className="block text-base text-muted-foreground">{o.text}</span>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
