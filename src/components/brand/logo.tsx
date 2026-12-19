import { cn } from "@/lib/utils";

/** Mark: a stânjen measuring rod with three ticks. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className={cn("size-5", className)} fill="none">
      <rect x="2.5" y="8" width="19" height="8" rx="1.6" fill="var(--brand)" />
      <path d="M7 8v3.6M12 8v5.2M17 8v3.6" stroke="var(--brand-foreground)" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2 font-heading text-[1.625rem] font-semibold tracking-[-0.02em]", className)}>
      <LogoMark className="size-7" />
      Răzeș
    </span>
  );
}
