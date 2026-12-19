"use client";
import { Autocomplete } from "@base-ui/react/autocomplete";
import { CaretDownIcon } from "@phosphor-icons/react";
import { useEffect, useMemo, useState } from "react";
import { useCommonsCounty } from "@/components/app/commons-county";
import { Label } from "@/components/ui/label";
import { useT } from "@/i18n/client";
import { COUNTIES } from "@/lib/geo/counties";
import { countyByName, type Place, searchPlaces } from "@/lib/geo/match";
import { cn } from "@/lib/utils";

/**
 * "Județ" and "Localitate" as a field with a searchable list (SIRUTA, see scripts/build-localities.mjs). The list only
 * suggests: whatever the user types is kept, so a village missing from the list or written differently still works.
 */
const lists = new Map<string, Promise<Place[]>>();
function loadCounty(slug: string): Promise<Place[]> {
  let p = lists.get(slug);
  if (!p) {
    p = fetch(`/geo/${slug}.json`)
      .then((r) => (r.ok ? r.json() : []))
      .then((rows: [string, string][]) => rows.map(([name, of]) => ({ name, of })))
      .catch(() => []);
    lists.set(slug, p);
  }
  return p;
}

const inputClass =
  "h-11 w-full min-w-0 rounded-md border border-input bg-card px-3 py-1 text-base outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive";

function PlaceField({
  id,
  label,
  value,
  onChange,
  places,
  placeholder,
  hint,
  required,
  inputClassName,
  labelHidden,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  places: Place[];
  placeholder?: string;
  hint?: string;
  required?: boolean;
  inputClassName?: string;
  /** Tables of several rows show the column title once; each field keeps its own label for screen readers. */
  labelHidden?: boolean;
}) {
  const t = useT();
  const filtered = useMemo(() => searchPlaces(places, value), [places, value]);
  return (
    <div className={labelHidden ? undefined : "space-y-1.5"}>
      <Label htmlFor={id} className={labelHidden ? "sr-only" : undefined}>
        {label}
      </Label>
      <Autocomplete.Root
        items={places}
        filteredItems={filtered}
        value={value}
        onValueChange={(v) => onChange(v)}
        itemToStringValue={(p: Place) => p.name}
        openOnInputClick
      >
        <div className="relative">
          <Autocomplete.Input
            id={id}
            required={required}
            placeholder={placeholder}
            autoComplete="off"
            className={cn(inputClass, places.length > 0 && "pr-9", inputClassName)}
          />
          {places.length > 0 && (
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
            <Autocomplete.Popup className="max-h-[min(20rem,var(--available-height))] w-(--anchor-width) min-w-56 overflow-y-auto rounded-md bg-popover py-1 text-base text-popover-foreground shadow-md ring-1 ring-foreground/10 empty:hidden">
              {places.length > 0 && (
                <Autocomplete.Empty className="px-3 py-2 text-muted-foreground empty:hidden">
                  {t("Nu e în listă; rămâne cum ați scris.")}
                </Autocomplete.Empty>
              )}
              <Autocomplete.List>
                {(p: Place) => (
                  <Autocomplete.Item
                    key={`${p.name}|${p.of}`}
                    value={p}
                    className="flex cursor-default items-baseline gap-2 px-3 py-1.5 outline-none select-none data-highlighted:bg-brand-soft"
                  >
                    <span>{p.name}</span>
                    {p.of && <span className="text-xs text-muted-foreground">{p.of}</span>}
                  </Autocomplete.Item>
                )}
              </Autocomplete.List>
            </Autocomplete.Popup>
          </Autocomplete.Positioner>
        </Autocomplete.Portal>
      </Autocomplete.Root>
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

const COUNTY_PLACES: Place[] = COUNTIES.map((c) => ({ name: c.name, of: "" }));

export function CountyPicker(props: {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  required?: boolean;
  inputClassName?: string;
  labelHidden?: boolean;
}) {
  const t = useT();
  return <PlaceField {...props} places={COUNTY_PLACES} placeholder={t("Căutați județul")} />;
}

/** Villages and towns of `county` (the commons' county when adding members); free text when the county is unknown. */
export function LocalityPicker({
  county,
  ...props
}: {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  /** Omitted: the active commons' county. */
  county?: string | null;
  required?: boolean;
  hint?: string;
  inputClassName?: string;
  labelHidden?: boolean;
  placeholder?: string;
}) {
  const t = useT();
  const commonsCounty = useCommonsCounty();
  const slug = countyByName(county === undefined ? commonsCounty : county)?.slug ?? null;
  const [places, setPlaces] = useState<Place[]>([]);
  useEffect(() => {
    let live = true;
    if (!slug) {
      setPlaces([]);
      return;
    }
    loadCounty(slug).then((p) => live && setPlaces(p));
    return () => {
      live = false;
    };
  }, [slug]);
  return <PlaceField {...props} places={places} placeholder={props.placeholder || (slug ? t("Căutați satul sau orașul") : undefined)} />;
}
