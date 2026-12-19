"use client";
import { useState } from "react";
import { Label } from "@/components/ui/label";
import { useLocale, useT } from "@/i18n/client";
import { i18nKey } from "@/i18n/ro";
import { UNITS } from "@/lib/profile-defaults";
import { cn } from "@/lib/utils";

/**
 * Statute settings as lists to pick from (onboarding step 3 and Settings): the share unit and the quorum, each with an
 * "other" entry that opens a field for a value the list does not have.
 */
const OTHER = "__other__";

/** What each common unit is, shown next to it in the list (the stored value stays the unit itself). */
const UNIT_HINT: Record<string, string> = {
  stânjeni: i18nKey("obști de moșneni"),
  ha: i18nKey("hectare"),
  drepturi: i18nKey("drepturi de proprietate"),
  părți: i18nKey("părți din întreg"),
  ari: i18nKey("1 ha = 100 ari"),
  jugăre: i18nKey("1 jugăr ≈ 0,58 ha"),
  öl: i18nKey("négyszögöl"),
  hold: i18nKey("1 hold = 1600 négyszögöl"),
  négyszögöl: i18nKey("1 hold = 1600 négyszögöl"),
};

export function UnitSelect({
  id,
  label,
  value,
  onChange,
  hint,
  error,
  selectClassName,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  hint?: string;
  error?: string | null;
  selectClassName?: string;
}) {
  const t = useT();
  const locale = useLocale();
  const units = UNITS[locale];
  const [other, setOther] = useState(() => value.trim() !== "" && !units.includes(value));
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <select
        id={id}
        value={other ? OTHER : value}
        aria-invalid={error ? true : undefined}
        onChange={(e) => {
          if (e.target.value === OTHER) {
            setOther(true);
            onChange("");
          } else {
            setOther(false);
            onChange(e.target.value);
          }
        }}
        className={selectClassName}
      >
        {units.map((u) => (
          <option key={u} value={u}>
            {UNIT_HINT[u] ? `${u} (${t(UNIT_HINT[u])})` : u}
          </option>
        ))}
        <option value={OTHER}>{t("Altă unitate…")}</option>
      </select>
      {other && (
        <input
          aria-label={t("Unitatea, cum scrie în statut")}
          placeholder={t("ex. boi, dramuri, fălci")}
          value={value}
          maxLength={40}
          onChange={(e) => onChange(e.target.value)}
          className={cn(selectClassName, "px-2.5")}
          autoFocus
        />
      )}
      {error ? <p className="text-xs text-destructive">{error}</p> : hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

const FIRST_CALL: [number, string][] = [
  [51, i18nKey("50 % + 1 (majoritatea)")],
  [50, i18nKey("jumătate (50 %)")],
  [60, i18nKey("60 %")],
  [67, i18nKey("două treimi (67 %)")],
  [75, i18nKey("trei sferturi (75 %)")],
];
const SECOND_CALL: [number, string][] = [
  [0, i18nKey("fără cvorum (oricâți participă)")],
  [25, i18nKey("un sfert (25 %)")],
  [33, i18nKey("o treime (33 %)")],
  [50, i18nKey("jumătate (50 %)")],
  [51, i18nKey("50 % + 1 (majoritatea)")],
];

export function QuorumSelect({
  id,
  label,
  call,
  value,
  onChange,
  hint,
  error,
  selectClassName,
}: {
  id: string;
  label: string;
  /** First call (a majority is usual) or second call (often no quorum at all). */
  call: 1 | 2;
  value: number;
  onChange: (v: number) => void;
  hint?: string;
  error?: string | null;
  selectClassName?: string;
}) {
  const t = useT();
  const options = call === 1 ? FIRST_CALL : SECOND_CALL;
  const [other, setOther] = useState(() => !Number.isNaN(value) && !options.some(([v]) => v === value));
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <select
        id={id}
        value={other ? OTHER : String(value)}
        aria-invalid={error ? true : undefined}
        onChange={(e) => {
          if (e.target.value === OTHER) setOther(true);
          else {
            setOther(false);
            onChange(Number(e.target.value));
          }
        }}
        className={selectClassName}
      >
        {options.map(([v, l]) => (
          <option key={v} value={v}>
            {t(l)}
          </option>
        ))}
        <option value={OTHER}>{t("Altă valoare…")}</option>
      </select>
      {other && (
        <div className="flex items-center gap-2">
          <input
            aria-label={t("Procentul cerut de statut")}
            inputMode="numeric"
            value={Number.isNaN(value) ? "" : String(value)}
            onChange={(e) => {
              const n = e.target.value.replace(/\D/g, "");
              onChange(n === "" ? Number.NaN : Math.min(100, Number(n)));
            }}
            className={cn(selectClassName, "w-28 px-2.5")}
            autoFocus
          />
          <span className="text-muted-foreground">%</span>
        </div>
      )}
      {error ? <p className="text-xs text-destructive">{error}</p> : hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}
