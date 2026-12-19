"use client";
import { useT } from "@/i18n/client";
import { statusLabel } from "@/i18n/ro";
import { cn } from "@/lib/utils";

const tone: Record<string, string> = {
  active: "bg-brand-soft text-brand",
  deceased: "bg-muted text-muted-foreground",
  succession: "bg-warning-soft text-[oklch(0.48_0.11_65)]",
  suspended: "bg-[oklch(0.96_0.02_27)] text-destructive",
  minor: "bg-[oklch(0.95_0.03_250)] text-[oklch(0.45_0.1_250)]",
  exited: "bg-muted text-muted-foreground",
};

export function StatusBadge({ status, className }: { status: string; className?: string }) {
  const t = useT();
  return (
    <span
      className={cn(
        "inline-flex min-h-7 items-center gap-1.5 rounded-md px-2.5 text-xs font-semibold whitespace-nowrap",
        tone[status] ?? tone.active,
        className,
      )}
    >
      <span className="size-1.5 rounded-full bg-current opacity-70" />
      {t(statusLabel[status] ?? status)}
    </span>
  );
}
