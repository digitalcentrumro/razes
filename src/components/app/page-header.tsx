import { cn } from "@/lib/utils";

export function PageHeader({
  title,
  description,
  actions,
  className,
  eyebrow,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
  eyebrow?: React.ReactNode;
}) {
  return (
    <div className={cn("mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-4 mobile:mb-5 mobile:gap-y-3.5", className)}>
      <div className="min-w-0 flex-[1_1_25rem] mobile:basis-full">
        {eyebrow && <div className="mb-2 text-base font-medium text-brand mobile:mb-1 mobile:text-xs">{eyebrow}</div>}
        <h1 className="text-page font-semibold mobile:text-[1.625rem] mobile:leading-tight">{title}</h1>
        {description && <p className="mt-1.5 max-w-[68ch] text-muted-foreground mobile:text-xs">{description}</p>}
      </div>
      {actions && <div className="flex max-w-full flex-wrap items-center gap-2 mobile:w-full">{actions}</div>}
    </div>
  );
}
