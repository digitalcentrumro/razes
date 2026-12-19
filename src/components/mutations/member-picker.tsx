"use client";
import { CaretUpDownIcon, CheckIcon } from "@phosphor-icons/react";
import { Command } from "cmdk";
import { useState } from "react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useLocale, useT } from "@/i18n/client";
import { formatShare } from "@/lib/domain/shares";
import { matches } from "@/lib/search";
import { cn } from "@/lib/utils";

export type PickMember = { id: string; fullName: string; registryNo: number; units: number; status: string; locality: string | null };

export function MemberPicker({
  members,
  value,
  onChange,
  placeholder,
  filter,
  id,
  hideUnits = false,
}: {
  members: PickMember[];
  value: string | null;
  onChange: (id: string) => void;
  placeholder?: string;
  filter?: (m: PickMember) => boolean;
  id?: string;
  /** Egalitarian commons: show the locality instead of the share. */
  hideUnits?: boolean;
}) {
  const t = useT();
  const locale = useLocale();
  const [open, setOpen] = useState(false);
  const sel = members.find((m) => m.id === value);
  const list = filter ? members.filter(filter) : members;
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        id={id}
        className="flex min-h-11 w-full items-center gap-2 rounded-md border border-input bg-background px-2.5 text-left text-[1rem] outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/25"
      >
        {sel ? (
          <span className="flex min-w-0 flex-1 items-center gap-2">
            <span className="text-xs tabular text-muted-foreground">{sel.registryNo}</span>
            <span className="wrap-anywhere">{sel.fullName}</span>
          </span>
        ) : (
          <span className="flex-1 text-muted-foreground">{placeholder ?? t("Alege membrul…")}</span>
        )}
        <CaretUpDownIcon className="size-4 text-muted-foreground" />
      </PopoverTrigger>
      <PopoverContent className="w-[30rem] p-0" align="start">
        <Command filter={(value, search) => (matches(value, search) ? 1 : 0)}>
          <label className="block px-3 pt-3 font-semibold" htmlFor="picker-search">
            {t("Caută după nume sau nr.")}
          </label>
          <div className="border-b border-border px-3 pt-1.5 pb-3">
            <Command.Input id="picker-search" autoFocus className="h-11 w-full rounded-md border border-input bg-background px-3 text-[1rem] outline-none" />
          </div>
          <Command.List className="max-h-72 overflow-y-auto p-1">
            <Command.Empty className="px-3 py-6 text-center text-base text-muted-foreground">{t("Niciun membru.")}</Command.Empty>
            {list.map((m) => (
              <Command.Item
                key={m.id}
                value={`${m.registryNo} ${m.fullName} ${m.locality ?? ""}`}
                onSelect={() => {
                  onChange(m.id);
                  setOpen(false);
                }}
                className="flex min-h-11 cursor-pointer items-center gap-2 rounded-md px-2 text-base data-[selected=true]:bg-accent"
              >
                <span className="w-8 text-right text-xs tabular text-muted-foreground">{m.registryNo}</span>
                <span className="flex-1 wrap-anywhere">{m.fullName}</span>
                <span className="text-xs tabular text-muted-foreground">{hideUnits ? (m.locality ?? "") : formatShare(m.units, 2, locale)}</span>
                <CheckIcon className={cn("size-4 text-brand", m.id === value ? "opacity-100" : "opacity-0")} />
              </Command.Item>
            ))}
          </Command.List>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
