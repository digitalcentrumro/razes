"use client";
import { useEffect, useState } from "react";
import { useT } from "@/i18n/client";
import { i18nKey } from "@/i18n/ro";
import { cn } from "@/lib/utils";

export const TEXT_SIZE_COOKIE = "razes_text";
export const TEXT_SIZES = [
  { id: "md", label: i18nKey("Text normal"), short: i18nKey("Normal"), glyph: "text-[0.9rem]" },
  { id: "lg", label: i18nKey("Text mare"), short: i18nKey("Mare"), glyph: "text-[1.15rem]" },
  { id: "xl", label: i18nKey("Text foarte mare"), short: i18nKey("Foarte mare"), glyph: "text-[1.4rem]" },
] as const;
const SIZES = TEXT_SIZES;

/** Enlarges the whole interface (it is sized in rem) and remembers the choice for a year. */
export function applyTextSize(id: string) {
  if (id === "md") delete document.documentElement.dataset.text;
  else document.documentElement.dataset.text = id;
  // biome-ignore lint/suspicious/noDocumentCookie: plain preference cookie, read on the server
  document.cookie = `${TEXT_SIZE_COOKIE}=${id}; path=/; max-age=31536000; samesite=lax`;
}

/** "Text A A A": enlarges the whole interface (it is sized in rem) and remembers the choice for a year. */
export function TextSizeSwitcher({ className }: { className?: string }) {
  const t = useT();
  const [size, setSize] = useState("md");
  useEffect(() => setSize(document.documentElement.dataset.text ?? "md"), []);
  return (
    <div
      className={cn("inline-flex items-center rounded-md border border-border bg-card p-0.5", className)}
      role="radiogroup"
      aria-label={t("Mărimea textului")}
    >
      <span aria-hidden className="pr-1 pl-2 text-base text-muted-foreground">
        {t("Text")}
      </span>
      {SIZES.map((s) => (
        <button
          key={s.id}
          type="button"
          role="radio"
          aria-checked={size === s.id}
          aria-label={t(s.label)}
          title={t(s.label)}
          onClick={() => {
            setSize(s.id);
            applyTextSize(s.id);
          }}
          className={cn(
            "flex h-9 w-9 items-center justify-center rounded-[0.3571rem] font-semibold leading-none transition-colors",
            s.glyph,
            size === s.id ? "bg-brand-soft text-brand" : "text-muted-foreground hover:text-foreground",
          )}
        >
          A
        </button>
      ))}
    </div>
  );
}
