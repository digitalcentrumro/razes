"use client";
import { MagnifyingGlassIcon, QuestionIcon } from "@phosphor-icons/react";
import { useT } from "@/i18n/client";
import { useCommandCenter } from "./command-center";
import { DisplaySettings } from "./display-settings";
import { Kbd } from "./kbd";

export function Topbar() {
  const t = useT();
  const { openPalette, openHelp } = useCommandCenter();
  return (
    <div className="no-print sticky top-0 z-20 flex min-h-16 mobile:hidden flex-wrap items-center gap-3 border-b border-border bg-background px-[clamp(1.25rem,3vw,3rem)] py-2">
      <button
        type="button"
        onClick={openPalette}
        className="mr-auto flex min-h-11 min-w-0 max-w-[33rem] flex-[1_1_16rem] items-center gap-2 rounded-md border border-border bg-sidebar px-2.5 text-base text-muted-foreground transition-colors hover:border-input hover:text-foreground"
      >
        <MagnifyingGlassIcon className="size-4" />
        <span className="flex-1 py-1 text-left">{t("Caută un membru sau o comandă…")}</span>
        <Kbd>Ctrl</Kbd>
        <Kbd>K</Kbd>
      </button>
      <DisplaySettings />
      <button
        type="button"
        onClick={openHelp}
        aria-label={t("Ajutor și scurtături")}
        className="flex size-10 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground"
      >
        <QuestionIcon className="size-6" />
      </button>
    </div>
  );
}
