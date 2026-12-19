"use client";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

/** "1.200", "1 200" or "1200" → 1200; anything else → NaN. */
export function parseCount(s: string) {
  const clean = s.replace(/[\s.]/g, "");
  return /^\d+$/.test(clean) ? Number(clean) : Number.NaN;
}

/** Label above the field, an optional hint under it and, when the value is not right, a plain sentence in red. */
export function TextField({
  label,
  id,
  value,
  onChange,
  hint,
  error,
  required,
  numeric,
  placeholder,
  list,
  className,
}: {
  label: string;
  id: string;
  value: string;
  onChange: (v: string) => void;
  hint?: string;
  error?: string | null;
  required?: boolean;
  numeric?: boolean;
  placeholder?: string;
  list?: string;
  className?: string;
}) {
  const describedBy = [hint ? `${id}-hint` : null, error ? `${id}-error` : null].filter(Boolean).join(" ") || undefined;
  return (
    <div className={cn("space-y-1.5", className)}>
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        value={value}
        required={required}
        placeholder={placeholder}
        list={list}
        inputMode={numeric ? "numeric" : undefined}
        autoComplete="off"
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        onChange={(e) => onChange(e.target.value)}
        className="text-[1.0625rem] md:text-[1.0625rem]"
      />
      {hint && (
        <p id={`${id}-hint`} className="text-xs text-muted-foreground">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className="text-base font-medium text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

/** Large radio cards: one question, two or three plain answers. */
export function ChoiceCards<T extends string>({
  legend,
  name,
  value,
  onChange,
  options,
  large = false,
}: {
  legend: string;
  name: string;
  value: T;
  onChange: (v: T) => void;
  options: { value: T; title: string; text: string; example?: string }[];
  large?: boolean;
}) {
  return (
    <fieldset>
      <legend className={cn("mb-3 font-semibold", large ? "sr-only" : "text-base")}>{legend}</legend>
      <div className={cn("grid gap-4", large ? "grid-cols-1" : "grid-cols-2")}>
        {options.map((o) => (
          <label
            key={o.value}
            className={cn(
              "flex cursor-pointer gap-4 rounded-lg border border-border bg-background transition-colors hover:border-input",
              large ? "px-6 py-5" : "px-4 py-3.5",
              value === o.value && "border-brand bg-brand-soft/60 hover:border-brand",
            )}
          >
            <input
              type="radio"
              name={name}
              className={cn("shrink-0 accent-[var(--brand)]", large ? "mt-1.5 size-5" : "mt-1 size-4")}
              checked={value === o.value}
              onChange={() => onChange(o.value)}
            />
            <span className="min-w-0">
              <span className={cn("block font-semibold", large ? "text-[1.25rem]" : "text-base")}>{o.title}</span>
              <span className={cn("mt-1 block text-muted-foreground", large ? "text-[1.0625rem]" : "text-base")}>{o.text}</span>
              {o.example && <span className="mt-2 block text-base text-foreground/80 tabular-nums">{o.example}</span>}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
