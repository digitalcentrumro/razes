import { cn } from "@/lib/utils";

export function Kbd({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <kbd
      className={cn(
        "inline-flex min-h-6 min-w-6 items-center justify-center rounded-[0.2857rem] border border-border bg-background px-1 font-sans text-xs font-medium text-muted-foreground mobile:hidden",
        className,
      )}
    >
      {children}
    </kbd>
  );
}
