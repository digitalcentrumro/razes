"use client";
import { Autocomplete } from "@base-ui/react/autocomplete";
import { CaretDownIcon } from "@phosphor-icons/react";
import { useMemo } from "react";
import { useT } from "@/i18n/client";
import { matches } from "@/lib/search";
import { cn } from "@/lib/utils";

export type Suggestion = { value: string; hint?: string };

const inputClass =
  "h-11 w-full min-w-0 rounded-md border border-input bg-background px-3 py-1 text-[1rem] outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";

/**
 * A text field with a list of suggestions in the app's own style (instead of the browser's <datalist>, which each
 * browser draws differently). The list only suggests: whatever is typed is kept. Matching ignores diacritics and case.
 */
export function SuggestInput({
  id,
  value,
  onChange,
  suggestions,
  placeholder,
  required,
  maxLength,
  minLength,
  className,
}: {
  id: string;
  value: string;
  onChange: (v: string) => void;
  suggestions: (string | Suggestion)[];
  placeholder?: string;
  required?: boolean;
  maxLength?: number;
  minLength?: number;
  className?: string;
}) {
  const t = useT();
  const items = useMemo(() => suggestions.map((s) => (typeof s === "string" ? { value: s } : s)), [suggestions]);
  // An exact pick shows the whole list again when reopened; while typing, only what matches.
  const filtered = useMemo(
    () => (!value.trim() || items.some((i) => i.value === value) ? items : items.filter((i) => matches([i.value, i.hint], value))).slice(0, 50),
    [items, value],
  );
  // The root renders a hidden form input after its children: kept inside this wrapper and out of the flow, so the field
  // lines up with its neighbours in a row.
  return (
    <div className={cn("relative [&>input]:absolute [&>input]:bottom-0", className)}>
    <Autocomplete.Root
      items={items}
      filteredItems={filtered}
      value={value}
      onValueChange={(v) => onChange(v)}
      itemToStringValue={(s: Suggestion) => s.value}
      openOnInputClick
    >
      <div className="relative">
        <Autocomplete.Input
          id={id}
          required={required}
          maxLength={maxLength}
          minLength={minLength}
          placeholder={placeholder}
          autoComplete="off"
          className={cn(inputClass, items.length > 0 && "pr-9")}
        />
        {items.length > 0 && (
          <Autocomplete.Trigger
            aria-label={t("Arată lista")}
            className="absolute inset-y-0 right-0 flex w-9 items-center justify-center text-muted-foreground hover:text-foreground"
          >
            <CaretDownIcon className="size-4" />
          </Autocomplete.Trigger>
        )}
      </div>
      <Autocomplete.Portal>
        <Autocomplete.Positioner sideOffset={4} className="z-[60] outline-none">
          <Autocomplete.Popup className="max-h-[min(18rem,var(--available-height))] w-(--anchor-width) min-w-48 overflow-y-auto rounded-md bg-popover py-1 text-base text-popover-foreground shadow-md ring-1 ring-foreground/10 empty:hidden">
            <Autocomplete.List>
              {(s: Suggestion) => (
                <Autocomplete.Item
                  key={`${s.value}|${s.hint ?? ""}`}
                  value={s}
                  className="flex cursor-default items-baseline justify-between gap-3 px-3 py-1.5 outline-none select-none data-highlighted:bg-brand-soft"
                >
                  <span className="wrap-anywhere">{s.value}</span>
                  {s.hint && <span className="shrink-0 text-xs text-muted-foreground">{s.hint}</span>}
                </Autocomplete.Item>
              )}
            </Autocomplete.List>
          </Autocomplete.Popup>
        </Autocomplete.Positioner>
      </Autocomplete.Portal>
    </Autocomplete.Root>
    </div>
  );
}
