import { MagnifyingGlassIcon } from "@phosphor-icons/react";
import type { ComponentProps } from "react";
import { Kbd } from "./kbd";

export function ListSearch({ label, shortcut, ...input }: ComponentProps<"input"> & { label: string; shortcut?: string }) {
  return (
    <label className="block min-w-0 max-w-full flex-[1_1_21rem] space-y-1.5 font-semibold">
      <span>{label}</span>
      <span className="relative block">
        <MagnifyingGlassIcon aria-hidden className="absolute top-1/2 left-3 size-5 -translate-y-1/2 text-muted-foreground" />
        <input {...input} className="h-11 w-full rounded-md border border-input bg-card pr-16 pl-10 font-normal mobile:pr-3" />
        {shortcut && (
          <Kbd aria-hidden className="absolute top-1/2 right-3 -translate-y-1/2">
            {shortcut}
          </Kbd>
        )}
      </span>
    </label>
  );
}
