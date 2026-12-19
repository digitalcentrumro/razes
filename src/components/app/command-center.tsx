"use client";
import {
  ArrowsLeftRightIcon,
  CalendarCheckIcon,
  ChartBarIcon,
  FilesIcon,
  GaugeIcon,
  GearSixIcon,
  IdentificationBadgeIcon,
  KeyboardIcon,
  ListChecksIcon,
  PackageIcon,
  ScrollIcon,
  UserMinusIcon,
  UserPlusIcon,
  UsersThreeIcon,
} from "@phosphor-icons/react";
import { Command } from "cmdk";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useT } from "@/i18n/client";
import { i18nKey } from "@/i18n/ro";
import { matches } from "@/lib/search";
import { createHrefFor, SHORTCUTS } from "@/lib/shortcuts";
import { cn } from "@/lib/utils";
import { paletteMembersAction } from "@/server/actions/palette";
import { Kbd } from "./kbd";

type Ctx = { openPalette: () => void; openHelp: () => void };
const CommandCtx = createContext<Ctx>({ openPalette: () => {}, openHelp: () => {} });
export const useCommandCenter = () => useContext(CommandCtx);

const NAV = [
  { href: "/app", label: i18nKey("Panou"), icon: GaugeIcon, keys: "g p" },
  { href: "/app/membri", label: i18nKey("Membri și cote"), icon: UsersThreeIcon, keys: "g m" },
  { href: "/app/mutatii", label: i18nKey("Schimbări în registru"), icon: ScrollIcon, keys: "g u" },
  { href: "/app/adunari", label: i18nKey("Adunări generale"), icon: CalendarCheckIcon, keys: "g a" },
  { href: "/app/conducere", label: i18nKey("Conducere"), icon: IdentificationBadgeIcon, keys: "g c" },
  { href: "/app/impartiri", label: i18nKey("Împărțiri"), icon: PackageIcon, keys: "g i" },
  { href: "/app/documente", label: i18nKey("Documente"), icon: FilesIcon, keys: "g d" },
  { href: "/app/rapoarte", label: i18nKey("Rapoarte"), icon: ChartBarIcon, keys: "g r" },
  { href: "/app/setari", label: i18nKey("Setări"), icon: GearSixIcon, keys: "g s" },
];
const NAV_EGAL = [
  NAV[0],
  { href: "/app/membri", label: i18nKey("Tabelul proprietarilor"), icon: UsersThreeIcon, keys: "g m" },
  { href: "/app/tabel-anual", label: i18nKey("Tabel anual"), icon: ListChecksIcon, keys: "g t" },
  ...NAV.slice(2),
];
const ACTIONS_EGAL = [
  { href: "/app/membri?adauga=1", label: i18nKey("Adaugă membri (import din Excel)"), icon: UserPlusIcon },
  { href: "/app/tabel-anual", label: i18nKey("Actualizarea anuală a tabelului"), icon: ListChecksIcon },
  { href: "/app/tabel-anual#iesiri", label: i18nKey("Înregistrează un deces"), icon: UserMinusIcon },
  { href: "/app/adunari?nou=1", label: i18nKey("Convoacă o adunare generală"), icon: CalendarCheckIcon },
  { href: "/app/impartiri?nou=1", label: i18nKey("Calculează o împărțire (lemne / dividende)"), icon: ListChecksIcon },
  { href: "/app/adunari/hotarari", label: i18nKey("Urmărește hotărârile adoptate"), icon: ListChecksIcon },
  { href: "/app/conducere?nou=1", label: i18nKey("Adaugă un mandat în conducere"), icon: IdentificationBadgeIcon },
];
const ACTIONS = [
  { href: "/app/membri?adauga=1", label: i18nKey("Adaugă membri (import din Excel)"), icon: UserPlusIcon },
  { href: "/app/mutatii/nou?tip=mostenire", label: i18nKey("Înregistrează o moștenire"), icon: ScrollIcon },
  { href: "/app/mutatii/nou?tip=transfer", label: i18nKey("Înregistrează un transfer de cote"), icon: ArrowsLeftRightIcon },
  { href: "/app/adunari?nou=1", label: i18nKey("Convoacă o adunare generală"), icon: CalendarCheckIcon },
  { href: "/app/impartiri?nou=1", label: i18nKey("Calculează o împărțire (lemne / dividende)"), icon: ListChecksIcon },
  { href: "/app/adunari/hotarari", label: i18nKey("Urmărește hotărârile adoptate"), icon: ListChecksIcon },
  { href: "/app/conducere?nou=1", label: i18nKey("Adaugă un mandat în conducere"), icon: IdentificationBadgeIcon },
];

function isTyping(e: KeyboardEvent) {
  const t = e.target as HTMLElement | null;
  return !!t && (t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName));
}

/** `registerMode` comes from the shell layout; egalitarian commons get the owners' table and yearly-update entries. */
export function CommandCenter({ children, registerMode = "shares" }: { children: React.ReactNode; registerMode?: string }) {
  const egal = registerMode === "egalitarian";
  const nav = egal ? NAV_EGAL : NAV;
  const actions = egal ? ACTIONS_EGAL : ACTIONS;
  const t = useT();
  const router = useRouter();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [help, setHelp] = useState(false);
  const [members, setMembers] = useState<{ id: string; fullName: string; registryNo: number; locality: string | null }[] | null>(null);
  const seq = useRef<{ key: string; at: number } | null>(null);

  const go = useCallback(
    (href: string) => {
      setOpen(false);
      router.push(href);
    },
    [router],
  );

  // Preload once after mount so the first search already includes members.
  useEffect(() => {
    const t = setTimeout(
      () =>
        paletteMembersAction()
          .then(setMembers)
          .catch(() => setMembers([])),
      400,
    );
    return () => clearTimeout(t);
  }, []);
  useEffect(() => {
    if (open)
      paletteMembersAction()
        .then(setMembers)
        .catch(() => {});
  }, [open]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((o) => !o);
        return;
      }
      if (isTyping(e) || e.ctrlKey || e.metaKey || e.altKey) return;
      if (document.querySelector("[role=dialog]")) return;
      if (e.key === "?") {
        e.preventDefault();
        setHelp(true);
        return;
      }
      const now = Date.now();
      if (seq.current?.key === "g" && now - seq.current.at < 1200) {
        const s = SHORTCUTS.find((x) => x.keys[0] === "g" && x.keys[1] === e.key.toLowerCase());
        seq.current = null;
        if (s?.href) {
          e.preventDefault();
          router.push(s.href);
        }
        return;
      }
      if (e.key === "g") {
        seq.current = { key: "g", at: now };
        return;
      }
      if (e.key === "c") {
        e.preventDefault();
        router.push(createHrefFor(pathname));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [router, pathname]);

  const ctx = useMemo(() => ({ openPalette: () => setOpen(true), openHelp: () => setHelp(true) }), []);
  const groups = useMemo(() => {
    const g = new Map<string, typeof SHORTCUTS>();
    for (const s of SHORTCUTS) g.set(s.group, [...(g.get(s.group) ?? []), s]);
    return [...g.entries()];
  }, []);

  return (
    <CommandCtx.Provider value={ctx}>
      {children}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          className="gap-0 overflow-hidden p-0 sm:max-w-[44.2857rem] mobile:top-0 mobile:bottom-auto mobile:max-h-[85dvh] mobile:animate-none! mobile:rounded-t-none mobile:rounded-b-2xl mobile:p-0 mobile:pt-[env(safe-area-inset-top)]"
          showCloseButton={false}
        >
          <DialogTitle className="sr-only">{t("Paleta de comenzi")}</DialogTitle>
          <Command
            label={t("Paleta de comenzi")}
            filter={(value, search, keywords) => (matches([value, ...(keywords ?? [])], search) ? 1 : 0)}
            className="[&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:pt-3 [&_[cmdk-group-heading]]:pb-1 [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:text-muted-foreground"
          >
            <label className="block px-4 pt-3 font-semibold" htmlFor="command-search">
              {t("Paleta de comenzi")}
            </label>
            <div className="flex items-center gap-2 border-b border-border px-4 pt-1.5 pb-3">
              <Command.Input
                id="command-search"
                autoFocus
                placeholder={t("Caută un membru, o pagină sau o acțiune…")}
                className="h-12 w-full min-w-0 flex-1 rounded-md border border-input bg-background px-3 text-[1.0714rem] outline-none placeholder:text-muted-foreground mobile:text-base"
              />
              <button type="button" onClick={() => setOpen(false)} className="h-12 shrink-0 px-2 font-medium text-brand desk:hidden">
                {t("Închide")}
              </button>
            </div>
            <Command.List className="max-h-[min(30rem,60dvh)] overflow-y-auto overscroll-contain p-1.5 mobile:max-h-[calc(85dvh-7rem)]">
              <Command.Empty className="px-4 py-8 text-center text-muted-foreground">{t("Nimic găsit.")}</Command.Empty>
              <Command.Group heading={t("Navigare")}>
                {nav.map((n) => (
                  <Item key={n.href} onSelect={() => go(n.href)} icon={<n.icon className="size-4" />} hint={n.keys}>
                    {t(n.label)}
                  </Item>
                ))}
              </Command.Group>
              <Command.Group heading={t("Acțiuni")}>
                {actions.map((n) => (
                  <Item key={n.href} onSelect={() => go(n.href)} icon={<n.icon className="size-4" />}>
                    {t(n.label)}
                  </Item>
                ))}
                <Item
                  onSelect={() => {
                    setOpen(false);
                    setHelp(true);
                  }}
                  icon={<KeyboardIcon className="size-4" />}
                  hint="?"
                  className="mobile:hidden"
                >
                  {t("Scurtături de tastatură")}
                </Item>
              </Command.Group>
              {members && members.length > 0 && (
                <Command.Group heading={t("Membri")}>
                  {members.map((m) => (
                    <Item
                      key={m.id}
                      value={`${m.registryNo} ${m.fullName} ${m.locality ?? ""}`}
                      onSelect={() => go(`/app/membri/${m.id}`)}
                      icon={<span className="w-7 text-right text-xs tabular text-muted-foreground">{m.registryNo}</span>}
                    >
                      {m.fullName}
                      {m.locality && <span className="ml-2 text-muted-foreground">{m.locality}</span>}
                    </Item>
                  ))}
                </Command.Group>
              )}
            </Command.List>
          </Command>
        </DialogContent>
      </Dialog>
      <Dialog open={help} onOpenChange={setHelp}>
        <DialogContent className="sm:max-w-[37.1429rem]">
          <DialogHeader>
            <DialogTitle>{t("Scurtături de tastatură")}</DialogTitle>
            <DialogDescription>{t("Funcționează oriunde în aplicație, mai puțin când scrii într-un câmp.")}</DialogDescription>
          </DialogHeader>
          <div className="mt-2 space-y-5">
            {groups.map(([group, items]) => (
              <div key={group}>
                <div className="mb-2 text-xs font-medium text-muted-foreground">{t(group)}</div>
                <ul className="divide-y divide-border rounded-lg border border-border">
                  {items.map((s) => (
                    <li key={s.label} className="flex items-center justify-between px-3 py-2">
                      <span>{t(s.label)}</span>
                      <span className="flex items-center gap-1">
                        {s.keys.map((k, i) => (
                          <span key={k} className="flex items-center gap-1">
                            {i > 0 && s.keys[0] === "g" && <span className="text-xs text-muted-foreground">{t("apoi")}</span>}
                            <Kbd>{k}</Kbd>
                          </span>
                        ))}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </CommandCtx.Provider>
  );
}

function Item({
  children,
  onSelect,
  icon,
  hint,
  value,
  className,
}: {
  className?: string;
  children: React.ReactNode;
  onSelect: () => void;
  icon?: React.ReactNode;
  hint?: string;
  value?: string;
}) {
  return (
    <Command.Item
      value={value}
      onSelect={onSelect}
      className={cn(
        "flex min-h-11 cursor-pointer items-center gap-2.5 rounded-md px-2.5 text-[1rem] data-[selected=true]:bg-accent mobile:min-h-12",
        className,
      )}
    >
      <span className="flex w-7 shrink-0 justify-center text-muted-foreground">{icon}</span>
      <span className="min-w-0 flex-1 wrap-anywhere">{children}</span>
      {hint && (
        <span className="flex gap-1 mobile:hidden">
          {hint.split(" ").map((k) => (
            <Kbd key={k}>{k}</Kbd>
          ))}
        </span>
      )}
    </Command.Item>
  );
}
